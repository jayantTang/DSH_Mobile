import Foundation
import XCTest
@testable import DSHKit

/// Current Hosts send byte-carrying unary results as multipart. The typed phone
/// client still consumes the older JSON envelope with base64 byte fields.
final class MultipartFormDataTests: XCTestCase {
    private let boundary = "----test-boundary"

    private func body(
        metadata: String,
        attachments: [(name: String, data: Data)]
    ) -> Data {
        var body = Data()
        for attachment in attachments {
            body.append(Data("--\(boundary)\r\n".utf8))
            body.append(Data("Content-Type: application/octet-stream\r\n".utf8))
            body.append(Data("Content-Disposition: form-data; name=\"\(attachment.name)\"\r\n\r\n".utf8))
            body.append(attachment.data)
            body.append(Data("\r\n".utf8))
        }
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"metadata\"\r\n\r\n".utf8))
        body.append(Data(metadata.utf8))
        body.append(Data("\r\n--\(boundary)--\r\n".utf8))
        return body
    }

    func testByteAttachmentBecomesBase64InTheJSONEnvelope() throws {
        let bytes = Data([0, 1, 2, 255, 13, 10, 45, 45])
        let metadata = """
        {"type":"server-response","rpcId":"r1","result":{"ok":true,"value":\
        {"offset":0,"data":null,"eof":true}},"attachments":[\
        {"path":["data"],"codec":"bytes","part":"bytes-0"}]}
        """
        let data = body(metadata: metadata, attachments: [("bytes-0", bytes)])

        let adapted = try XCTUnwrap(MultipartFormData.jsonEnvelope(
            from: data,
            contentType: "multipart/form-data; boundary=\"\(boundary)\""
        ))
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: adapted) as? [String: Any])
        let result = try XCTUnwrap(object["result"] as? [String: Any])
        let value = try XCTUnwrap(result["value"] as? [String: Any])
        XCTAssertEqual(value["data"] as? String, bytes.base64EncodedString())
        XCTAssertNil(object["attachments"], "the adapted envelope matches the normal JSON result")
    }

    func testAJSONEnvelopeWithoutAttachmentsStillAdapts() throws {
        let metadata = #"{"type":"server-response","rpcId":"r2","result":{"ok":true,"value":{"eof":true}}}"#
        let data = body(metadata: metadata, attachments: [])

        let adapted = try XCTUnwrap(MultipartFormData.jsonEnvelope(
            from: data,
            contentType: "multipart/form-data; boundary=\(boundary)"
        ))
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: adapted) as? [String: Any])
        XCTAssertEqual((object["result"] as? [String: Any])?["ok"] as? Bool, true)
    }

    func testMissingAttachmentPartIsNotAccepted() {
        let metadata = """
        {"type":"server-response","rpcId":"r3","result":{"ok":true,"value":\
        {"data":null}},"attachments":[{"path":["data"],"part":"missing"}]}
        """
        let data = body(metadata: metadata, attachments: [])

        XCTAssertNil(MultipartFormData.jsonEnvelope(
            from: data,
            contentType: "multipart/form-data; boundary=\(boundary)"
        ))
    }
}
