#if os(iOS)
import DSHDesign
import DSHKit
import SwiftUI

/// A block-level Markdown renderer tuned for chat transcripts.
///
/// `AttributedString(markdown:)` only handles inline syntax, so the block
/// structure — fenced code, headings, lists, quotes — is parsed here and each
/// block is handed to the right view. Streaming output is re-parsed on every
/// chunk, so the parse stays linear and allocation-light.
public struct MarkdownText: View {
    public let text: String
    /// Streaming text is rendered with a trailing caret and skips some work.
    public var isStreaming: Bool = false
    /// 所属消息的稳定身份（009 T020）：代码块高亮结果的 A 类缓存 key 前缀。
    /// 流式期间代码块降级为纯文本，结束后的第一次完整渲染才算高亮并回填缓存。
    public var cacheKey: String = ""

    /// 显式 public 初始化器（025 阶段4b）：信箱单元在装配层用它渲染信件正文。
    public init(text: String, isStreaming: Bool = false, cacheKey: String = "") {
        self.text = text
        self.isStreaming = isStreaming
        self.cacheKey = cacheKey
    }

    public var body: some View {
        if isStreaming {
            // Plain text while tokens arrive. Re-parsing markdown on every chunk
            // makes the layout jump: a half-typed heading, table or fence
            // appears, changes shape and disappears again under the reader's
            // eyes. The committed message renders fully formatted a moment
            // later, so nothing is lost by waiting.
            Text(text)
                .font(DSHTheme.Typography.body)
                .foregroundStyle(DSHTheme.labelPrimary)
                .lineSpacing(4)
                .fixedSize(horizontal: false, vertical: true)
        } else {
            blocks
        }
    }

    private var blocks: some View {
        VStack(alignment: .leading, spacing: DSHTheme.Spacing.tight) {
            ForEach(MarkdownBlock.parse(text)) { block in
                switch block.kind {
                case .paragraph(let content):
                    InlineMarkdown(text: content)
                        .font(DSHTheme.Typography.body)
                        .foregroundStyle(DSHTheme.labelPrimary)
                        // The desktop sets a 16/24 rhythm; SwiftUI's default
                        // leading is noticeably tighter and makes CJK prose
                        // feel cramped.
                        .lineSpacing(4)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)

                case .image(let alt, let preview):
                    MarkdownImageView(preview: preview, alt: alt)

                case .heading(let level, let content):
                    InlineMarkdown(text: content)
                        .font(.system(size: level <= 2 ? 18 : 16, weight: .semibold))
                        .foregroundStyle(DSHTheme.labelPrimary)
                        .textSelection(.enabled)
                        .padding(.top, level <= 2 ? DSHTheme.Spacing.hairline : 0)

                case .code(let language, let code):
                    CodeBlock(language: language, code: code, cacheKey: "\(cacheKey)#\(block.id)")

                case .listItem(let marker, let content):
                    HStack(alignment: .top, spacing: DSHTheme.Spacing.tight) {
                        Text(marker)
                            .font(DSHTheme.Typography.body)
                            .foregroundStyle(DSHTheme.labelTertiary)
                            .frame(minWidth: 18, alignment: .trailing)
                        InlineMarkdown(text: content)
                            .font(DSHTheme.Typography.body)
                            .foregroundStyle(DSHTheme.labelPrimary)
                            .lineSpacing(4)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                case .quote(let content):
                    HStack(alignment: .top, spacing: DSHTheme.Spacing.tight) {
                        Rectangle()
                            .fill(DSHTheme.border3)
                            .frame(width: 2)
                        InlineMarkdown(text: content)
                            .font(DSHTheme.Typography.body)
                            .foregroundStyle(DSHTheme.labelSecondary)
                            .lineSpacing(4)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                case .table(let headers, let rows):
                    MarkdownTable(headers: headers, rows: rows)

                case .rule:
                    Hairline()
                }
            }
        }
    }
}

/// Inline Markdown: bold, italic, inline code, links.
///
/// Falls back to the raw string when the markup does not parse, so a partial
/// stream never renders as an error. Internal (not private) so the search
/// panel can reuse `styled(_:)` for hit snippets.
struct InlineMarkdown: View {
    let text: String

    var body: some View {
        if let attributed = Self.styled(text) {
            Text(attributed)
        } else {
            Text(text)
        }
    }

    /// Parses inline markdown and gives inline code a monospace face.
    ///
    /// `AttributedString(markdown:)` records `.code` as a presentation intent
    /// but leaves the font alone, so `` `shell` `` rendered identically to the
    /// prose around it.
    static func styled(_ text: String) -> AttributedString? {
        guard var attributed = try? AttributedString(
            markdown: text,
            options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        ) else { return nil }

        for run in attributed.runs where run.inlinePresentationIntent?.contains(.code) == true {
            attributed[run.range].font = DSHTheme.Typography.codeInline
        }
        return attributed
    }
}

/// A fenced code block with a language badge and horizontal scrolling.
private struct CodeBlock: View {
    let language: String?
    let code: String
    /// 高亮结果的 A 类缓存 key（含块序号）；空串 = 不缓存（预览等一次性场景）。
    var cacheKey: String = ""
    @State private var didCopy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: DSHTheme.Spacing.hairline) {
                Text(language?.isEmpty == false ? language! : "code")
                    .font(DSHTheme.Typography.micro)
                    .foregroundStyle(DSHTheme.labelTertiary)
                Spacer(minLength: 0)
                Button {
                    UIPasteboard.general.string = code
                    didCopy = true
                    Task {
                        try? await Task.sleep(for: .seconds(1.5))
                        didCopy = false
                    }
                } label: {
                    Image(systemName: didCopy ? "checkmark" : "doc.on.doc")
                        .font(.system(size: 11))
                        .foregroundStyle(didCopy ? DSHTheme.success : DSHTheme.labelTertiary)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("复制代码")
            }
            .padding(.horizontal, DSHTheme.Spacing.tight)
            .padding(.vertical, 5)

            Hairline()

            ScrollView(.horizontal, showsIndicators: false) {
                // 高亮只发生在完整渲染（流式期整块纯文本，根本走不到这里）；
                // 结果进 A 类缓存，同一消息重渲染/回收回来都命中（T020）。
                Text(cacheKey.isEmpty
                     ? AttributedString(code)
                     : ChatCodeHighlight.highlighted(code: code, language: language, cacheKey: cacheKey))
                    .font(DSHTheme.Typography.code)
                    .foregroundStyle(DSHTheme.labelPrimary)
                    .textSelection(.enabled)
                    .padding(DSHTheme.Spacing.tight)
            }
        }
        .background(DSHTheme.codeBackground)
        .clipShape(RoundedRectangle(cornerRadius: DSHTheme.Radius.large, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: DSHTheme.Radius.large, style: .continuous)
                .stroke(DSHTheme.border1, lineWidth: 1)
        )
    }
}

// MARK: - Block parsing

/// One parsed Markdown block.
struct MarkdownBlock: Identifiable {
    enum Kind {
        case paragraph(String)
        case heading(level: Int, text: String)
        case code(language: String?, code: String)
        case listItem(marker: String, text: String)
        case image(alt: String, preview: ContentBlock.ImageAttachment)
        case quote(String)
        case table(headers: [String], rows: [[String]])
        case rule
    }

    let id: Int
    let kind: Kind

    /// Splits Markdown into blocks in a single pass.
    static func parse(_ text: String) -> [MarkdownBlock] {
        var blocks: [MarkdownBlock] = []
        var buffer: [String] = []
        var index = 0

        func flushParagraph() {
            guard !buffer.isEmpty else { return }
            let joined = buffer.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            buffer.removeAll(keepingCapacity: true)
            guard !joined.isEmpty else { return }
            blocks.append(MarkdownBlock(id: index, kind: .paragraph(joined)))
            index += 1
        }

        var lines = text.components(separatedBy: .newlines)[...]

        while let line = lines.first {
            lines = lines.dropFirst()
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            // Fenced code: consume until the closing fence.
            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") {
                flushParagraph()
                let fence = String(trimmed.prefix(3))
                let language = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                var code: [String] = []
                while let next = lines.first {
                    lines = lines.dropFirst()
                    if next.trimmingCharacters(in: .whitespaces).hasPrefix(fence) { break }
                    code.append(next)
                }
                blocks.append(
                    MarkdownBlock(
                        id: index,
                        kind: .code(language: language.isEmpty ? nil : language, code: code.joined(separator: "\n"))
                    )
                )
                index += 1
                continue
            }

            if trimmed.isEmpty {
                flushParagraph()
                continue
            }

            if let image = parseImage(trimmed) {
                flushParagraph()
                blocks.append(MarkdownBlock(id: index, kind: .image(alt: image.alt, preview: image.preview)))
                index += 1
                continue
            }

            if trimmed == "---" || trimmed == "***" || trimmed == "___" {
                flushParagraph()
                blocks.append(MarkdownBlock(id: index, kind: .rule))
                index += 1
                continue
            }

            // A table has to be recognised before anything else: its rows are
            // ordinary text to every other rule, and the desktop client emits
            // them often enough that rendering them raw is very visible.
            if trimmed.hasPrefix("|") {
                var tableLines = [line]
                while let next = lines.first,
                      next.trimmingCharacters(in: .whitespaces).hasPrefix("|") {
                    tableLines.append(next)
                    lines = lines.dropFirst()
                }
                if let table = parseTable(tableLines) {
                    flushParagraph()
                    blocks.append(MarkdownBlock(id: index, kind: .table(headers: table.headers, rows: table.rows)))
                    index += 1
                    continue
                }
                // Not actually a table: keep the lines as prose rather than
                // losing them.
                buffer.append(contentsOf: tableLines)
                continue
            }

            if let heading = parseHeading(trimmed) {
                flushParagraph()
                blocks.append(MarkdownBlock(id: index, kind: .heading(level: heading.level, text: heading.text)))
                index += 1
                continue
            }

            if trimmed.hasPrefix("> ") {
                flushParagraph()
                blocks.append(
                    MarkdownBlock(
                        id: index,
                        kind: .quote(String(trimmed.dropFirst(2)))
                    )
                )
                index += 1
                continue
            }

            if let item = parseListItem(line) {
                flushParagraph()
                blocks.append(MarkdownBlock(id: index, kind: .listItem(marker: item.marker, text: item.text)))
                index += 1
                continue
            }

            buffer.append(line)
        }

        flushParagraph()
        return blocks
    }

    /// Parses one standalone Markdown image that carries the preview reference
    /// in its `#dsh-preview=` fragment. Official DSH links keep the Host-local
    /// path for desktop/Web; the phone reads the preview attachment instead.
    private static func parseImage(
        _ line: String
    ) -> (alt: String, preview: ContentBlock.ImageAttachment)? {
        let characters = Array(line)
        guard characters.count > 5, characters[0] == "!", characters[1] == "[" else { return nil }
        var index = 2
        var alt = ""
        var escaped = false
        while index < characters.count {
            let character = characters[index]
            if escaped {
                alt.append(character)
                escaped = false
                index += 1
                continue
            }
            if character == "\\" {
                escaped = true
                index += 1
                continue
            }
            if character == "]" { break }
            alt.append(character)
            index += 1
        }
        guard index + 1 < characters.count,
              characters[index] == "]", characters[index + 1] == "(" else { return nil }
        index += 2
        while index < characters.count, characters[index].isWhitespace { index += 1 }
        guard index < characters.count else { return nil }

        var destination = ""
        if characters[index] == "<" {
            index += 1
            while index < characters.count, characters[index] != ">" {
                destination.append(characters[index])
                index += 1
            }
            guard index < characters.count, characters[index] == ">" else { return nil }
            index += 1
        } else {
            var depth = 0
            destinationLoop: while index < characters.count {
                let character = characters[index]
                switch character {
                case "\\":
                    index += 1
                    guard index < characters.count else { return nil }
                    destination.append(characters[index])
                    index += 1
                case "(":
                    depth += 1
                    destination.append(character)
                    index += 1
                case ")":
                    guard depth > 0 else { break destinationLoop }
                    depth -= 1
                    destination.append(character)
                    index += 1
                default:
                    if character.isWhitespace, depth == 0 { break destinationLoop }
                    destination.append(character)
                    index += 1
                }
            }
        }
        while index < characters.count, characters[index].isWhitespace { index += 1 }
        guard index < characters.count, characters[index] == ")" else { return nil }
        index += 1
        guard characters[index...].allSatisfy(\.isWhitespace) else { return nil }

        guard let hash = destination.firstIndex(of: "#") else { return nil }
        let fragment = String(destination[destination.index(after: hash)...])
        let rawPath = String(destination[..<hash])
        let path = rawPath.removingPercentEncoding ?? rawPath
        guard isAbsoluteHostPath(path) else { return nil }
        let prefix = "dsh-preview="
        guard fragment.hasPrefix(prefix) else { return nil }
        guard let preview = decodePreview(String(fragment.dropFirst(prefix.count))) else { return nil }
        return (alt, preview)
    }

    /// The fragment is base64url JSON. Keep this list field-for-field in sync
    /// with `iosPreviewFragment` in the connector's send_image tool.
    private static func decodePreview(_ encoded: String) -> ContentBlock.ImageAttachment? {
        var value = encoded
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        let padding = (4 - value.count % 4) % 4
        if padding > 0 { value += String(repeating: "=", count: padding) }
        guard let data = Data(base64Encoded: value) else { return nil }
        guard let reference = try? JSONDecoder().decode(PreviewReference.self, from: data) else { return nil }
        guard !reference.attachmentId.isEmpty, !reference.mediaType.isEmpty else { return nil }
        return ContentBlock.ImageAttachment(
            attachmentId: reference.attachmentId,
            mediaType: reference.mediaType,
            bytes: reference.bytes,
            width: reference.width,
            height: reference.height,
            name: reference.name
        )
    }

    private struct PreviewReference: Decodable {
        let attachmentId: String
        let mediaType: String
        let bytes: Int?
        let width: Int?
        let height: Int?
        let name: String?
    }

    private static func isAbsoluteHostPath(_ path: String) -> Bool {
        if path.hasPrefix("/") || path.hasPrefix("\\\\") { return true }
        let characters = Array(path)
        return characters.count >= 3
            && characters[0].isLetter
            && characters[1] == ":"
            && (characters[2] == "/" || characters[2] == "\\")
    }

    private static func parseHeading(_ line: String) -> (level: Int, text: String)? {
        var level = 0
        for character in line {
            if character == "#" { level += 1 } else { break }
        }
        guard (1...6).contains(level) else { return nil }
        let rest = line.dropFirst(level)
        guard rest.hasPrefix(" ") else { return nil }
        return (level, rest.trimmingCharacters(in: .whitespaces))
    }

    /// Splits pipe-delimited rows into a header and body.
    ///
    /// Returns nil unless the second row is a real alignment separator, so a
    /// single stray `|` in prose is not mistaken for a table.
    static func parseTable(_ lines: [String]) -> (headers: [String], rows: [[String]])? {
        guard lines.count >= 2 else { return nil }

        func cells(_ line: String) -> [String] {
            var text = line.trimmingCharacters(in: .whitespaces)
            if text.hasPrefix("|") { text.removeFirst() }
            if text.hasSuffix("|") { text.removeLast() }
            return text.components(separatedBy: "|").map { $0.trimmingCharacters(in: .whitespaces) }
        }

        let headers = cells(lines[0])
        let separator = cells(lines[1])
        guard !headers.isEmpty,
              separator.count == headers.count,
              separator.allSatisfy({ $0.contains("-") })
        else { return nil }

        let rows = lines.dropFirst(2)
            .map(cells)
            .filter { row in !row.allSatisfy { $0.isEmpty } }
        return (headers, rows)
    }

    private static func parseListItem(_ line: String) -> (marker: String, text: String)? {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        for bullet in ["- ", "* ", "+ "] where trimmed.hasPrefix(bullet) {
            return ("•", String(trimmed.dropFirst(bullet.count)))
        }
        // Ordered lists: "12. text"
        guard let dot = trimmed.firstIndex(of: "."), dot > trimmed.startIndex else { return nil }
        let number = trimmed[trimmed.startIndex..<dot]
        guard number.allSatisfy(\.isNumber), trimmed.index(after: dot) < trimmed.endIndex,
              trimmed[trimmed.index(after: dot)] == " " else { return nil }
        return ("\(number).", String(trimmed[trimmed.index(dot, offsetBy: 2)...]))
    }
}


/// A Markdown table rendered as a real grid.
///
/// The whole grid scrolls horizontally rather than squeezing every column into a
/// phone: tables in DSH output (comparisons, file inventories) are wide.
///
/// Every cell is given a **concrete width** and the rows are stacked by hand —
/// `VStack` of `HStack`s, not `Grid`. That is not cosmetic either, and it is the
/// second time this view has been fixed for the same class of bug:
///
/// * A `Grid` inside a horizontal `ScrollView` measures its rows before the
///   width is known, so a cell that only carried `maxWidth` reported one line of
///   height while drawing several — rows overlapped (the wide Spark table in a
///   real transcript exposed that).
/// * A concrete width fixed the plain cells but not the ones holding inline
///   code: `Text(AttributedString)` with a `.font` set per run still reported a
///   single-line height for a cell that wrapped over three lines, so the cell
///   was drawn three lines tall inside a one-line row and the next row's text
///   landed on top of it (the report-comparison table, whose cells are full of
///   `` `code` `` spans, exposed that).
///
/// With an `HStack` a row's height is simply its tallest child, and
/// `.fixedSize(vertical:)` makes each cell compute that height at its own width
/// before the row exists. Keep both: the widths and the hand-stacked rows are
/// what make the wrap deterministic.
///
/// The third failure of the same family was **where the row is painted**: the
/// tint and the hairline used to be attached to each cell, so every cell drew
/// its own bottom edge at its own height. A row whose columns wrapped into a
/// different number of lines therefore showed the short column's rule cutting
/// through the tall column's second line — the rows looked like they had
/// different heights. Painting now belongs to the row (`row(_:widths:isHeader:)`)
/// and cells are text only.
private struct MarkdownTable: View {
    let headers: [String]
    let rows: [[String]]

    /// Wide enough for a short sentence per line, so a column never becomes one
    /// word per line; narrow enough that two columns still fit a phone.
    private static let minTextWidth: CGFloat = 132
    private static let maxColumnWidth: CGFloat = 240
    private static let columnPadding: CGFloat = 16

    private var columnCount: Int {
        max(headers.count, rows.map(\.count).max() ?? 0)
    }

    /// Column widths are content-proportional.
    ///
    /// A fixed width for every column wastes most of a phone's screen on the
    /// `#` column of a numbered table, which is exactly what a real Spark-tuning
    /// table looks like. Weighting by the longest cell keeps that column narrow
    /// and gives the room to the columns that have something to say.
    private var widths: [CGFloat] {
        let longest = (0..<columnCount).map { index -> String in
            let header = headers.indices.contains(index) ? headers[index] : ""
            let cells = rows.compactMap { $0.indices.contains(index) ? $0[index] : nil }
            return ([header] + cells).max(by: { $0.count < $1.count }) ?? header
        }
        func textWidth(_ column: String) -> CGFloat {
            // CJK glyphs are about twice the advance width of a Latin one.
            let units = column.reduce(into: 0.0) { total, character in
                total += character.unicodeScalars.contains { $0.value > 0x2E80 } ? 2 : 1
            }
            // Capped at the equivalent of four lines: past that the wrap is fine.
            let wanted = max(Self.minTextWidth, min(units, 34) * 7 + 8)
            return min(wanted + Self.columnPadding, Self.maxColumnWidth)
        }
        return longest.map(textWidth)
    }

    var body: some View {
        // Read once: the width walk covers every cell in the table.
        let widths = self.widths
        let total = widths.reduce(0, +)
        return ScrollView(.horizontal, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 0) {
                row(headers, widths: widths, isHeader: true)
                ForEach(Array(rows.enumerated()), id: \.offset) { _, cells in
                    row(cells, widths: widths, isHeader: false)
                }
            }
            // The stack must not try to fill the scroll view: its width is the
            // sum of the columns, which is what makes the table scroll instead
            // of squeezing.
            .frame(width: total, alignment: .leading)
            .clipShape(RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                    .stroke(DSHTheme.border2, lineWidth: 1)
            )
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ cells: [String], widths: [CGFloat], isHeader: Bool) -> some View {
        HStack(alignment: .top, spacing: 0) {
            ForEach(0..<columnCount, id: \.self) { index in
                cell(cells.indices.contains(index) ? cells[index] : "",
                     isHeader: isHeader, width: widths[index])
            }
        }
        // 行高与行内的一切绘制都归这一行所有（第三次修同一类问题）：
        //
        // 底色和底线原先画在每个单元格上，于是**每条线的高度等于该格自己的内容高度**。
        // 两列字数不同、换行数不同，两条线就落在不同的 y 上——短的那列线压在长的那列
        // 文字中间，看起来像"行高对不上"，表格也就没有网格感（截图里 `本地通知
        // (UNUserNotificationCenter)` 那一行最明显）。网格是一个整体，不是每一格各画
        // 各的：把底色与底线提到行这一层之后，行高只有 `HStack` 一个所有者，所有列
        // 自然共用同一条底线。
        .background(alignment: .leading) {
            if isHeader {
                DSHTheme.layer3
            } else {
                // First column keeps its tint as a band: it is the row's leading
                // slice, so it spans the whole row height instead of one cell's.
                DSHTheme.layer2.frame(width: widths[0])
            }
        }
        .overlay(alignment: .bottom) {
            Rectangle().fill(DSHTheme.border1).frame(height: 1)
        }
    }

    @ViewBuilder
    private func cell(_ text: String, isHeader: Bool, width: CGFloat) -> some View {
        // Inline markdown, not `Text(text)`: table cells in real transcripts
        // contain emphasis and inline code, and rendering the raw source leaked
        // literal `**` into the table.
        //
        // Cells carry no background and no border: both belong to the row (see
        // `row`). A cell is only the text, sized to its column.
        InlineMarkdown(text: text)
            .font(isHeader ? DSHTheme.Typography.micro : DSHTheme.Typography.caption)
            .foregroundStyle(isHeader ? DSHTheme.labelSecondary : DSHTheme.labelPrimary)
            .multilineTextAlignment(.leading)
            // Wrap at the column width, then take the height that wrap needs.
            // Without `fixedSize` a cell whose runs carry their own fonts (inline
            // code) reports a single line and the row is built too short.
            .fixedSize(horizontal: false, vertical: true)
            .frame(width: width - Self.columnPadding, alignment: .leading)
            .padding(.horizontal, Self.columnPadding / 2)
            .frame(width: width, alignment: .leading)
            .padding(.vertical, 6)
    }
}
#endif
