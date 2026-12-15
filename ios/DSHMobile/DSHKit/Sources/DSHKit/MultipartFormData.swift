import Foundation

/// Decodes a Host unary result that arrived as `multipart/form-data`.
///
/// Current Hosts answer a byte-carrying Remote with a multipart body when the
/// result contains a `Uint8Array`: a JSON `metadata` part plus one binary part
/// per byte field. The phone's typed client and callers still expect the older
/// JSON envelope with those bytes as base64 strings, so adapt the one response
/// shape into the other at the transport boundary.
enum MultipartFormData {
    static func jsonEnvelope(from body: Data, contentType: String) -> Data? {
        guard let boundary = boundary(from: contentType),
              let parts = parts(in: body, boundary: boundary),
              let metadataData = parts["metadata"],
              let object = try? JSONSerialization.jsonObject(with: metadataData),
              var envelope = object as? [String: Any],
              var result = envelope["result"] as? [String: Any],
              var value = result["value"]
        else { return nil }

        if let attachments = envelope["attachments"] as? [[String: Any]] {
            for attachment in attachments {
                guard let path = attachment["path"] as? [String],
                      let partName = attachment["part"] as? String,
                      let bytes = parts[partName],
                      let updated = setting(value, path: path[...], to: bytes.base64EncodedString())
                else { return nil }
                value = updated
            }
        }
        result["value"] = value
        envelope["result"] = result
        envelope.removeValue(forKey: "attachments")
        return try? JSONSerialization.data(withJSONObject: envelope)
    }

    private static func setting(
        _ node: Any,
        path: ArraySlice<String>,
        to value: String
    ) -> Any? {
        guard let key = path.first else { return value }
        let rest = path.dropFirst()
        if var object = node as? [String: Any] {
            if rest.isEmpty {
                guard object.keys.contains(key) else { return nil }
                object[key] = value
                return object
            }
            guard let child = object[key],
                  let updated = setting(child, path: rest, to: value)
            else { return nil }
            object[key] = updated
            return object
        }
        if var array = node as? [Any], let index = Int(key), array.indices.contains(index) {
            if rest.isEmpty {
                array[index] = value
                return array
            }
            guard let updated = setting(array[index], path: rest, to: value) else { return nil }
            array[index] = updated
            return array
        }
        return nil
    }

    private static func boundary(from contentType: String) -> String? {
        for item in contentType.split(separator: ";") {
            let part = String(item).trimmingCharacters(in: .whitespaces)
            guard let equals = part.firstIndex(of: "=") else { continue }
            let name = String(part[..<equals]).trimmingCharacters(in: .whitespaces).lowercased()
            guard name == "boundary" else { continue }
            var value = String(part[part.index(after: equals)...]).trimmingCharacters(in: .whitespaces)
            if value.first == "\"", value.last == "\"", value.count >= 2 {
                value = String(value.dropFirst().dropLast())
            }
            return value.isEmpty ? nil : value
        }
        return nil
    }

    private static func parts(in body: Data, boundary: String) -> [String: Data]? {
        let opening = Data("--\(boundary)\r\n".utf8)
        let delimiter = Data("\r\n--\(boundary)".utf8)
        guard let openingRange = body.range(of: opening) else { return nil }
        var cursor = openingRange.upperBound

        var parsed: [String: Data] = [:]
        while cursor < body.endIndex {
            guard let delimiterRange = body.range(of: delimiter, in: cursor..<body.endIndex) else {
                return nil
            }
            guard let part = parsePart(body[cursor..<delimiterRange.lowerBound]) else { return nil }
            parsed[part.name] = part.data

            var after = delimiterRange.upperBound
            if body[after...].starts(with: Data("--".utf8)) { return parsed }
            guard body[after...].starts(with: Data("\r\n".utf8)) else { return nil }
            after += 2
            cursor = after
        }
        return nil
    }

    private static func parsePart(_ part: Data.SubSequence) -> (name: String, data: Data)? {
        guard let headerEnd = part.range(of: Data("\r\n\r\n".utf8)),
              let headers = String(data: Data(part[..<headerEnd.lowerBound]), encoding: .utf8),
              let name = headerName(in: headers)
        else { return nil }
        return (name, Data(part[headerEnd.upperBound...]))
    }

    private static func headerName(in headers: String) -> String? {
        for line in headers.components(separatedBy: "\r\n") {
            guard line.lowercased().hasPrefix("content-disposition:") else { continue }
            return parameter("name", in: line)
        }
        return nil
    }

    private static func parameter(_ name: String, in header: String) -> String? {
        guard let range = header.range(of: "\(name)=", options: .caseInsensitive) else { return nil }
        var rest = header[range.upperBound...]
        if rest.first == "\"" {
            rest = rest.dropFirst()
            guard let end = rest.firstIndex(of: "\"") else { return nil }
            return String(rest[..<end])
        }
        let token = rest.prefix { !$0.isWhitespace && $0 != ";" }
        return token.isEmpty ? nil : String(token)
    }
}
