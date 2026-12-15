#if os(iOS)
import DSHKit
import SwiftUI

/// One official Markdown image in an assistant reply.
///
/// The link's path is the Host-local original (the desktop/Web image), while
/// its `#dsh-preview=` fragment carries the durable preview attachment the
/// phone can load through `session/attachment`. The thumbnail reuses the same
/// loader, cache, placeholder sizing and full-screen viewer as tool-result
/// images, so iOS and desktop show the same picture without a second protocol.
struct MarkdownImageView: View {
    let preview: ContentBlock.ImageAttachment
    let alt: String

    var body: some View {
        AttachmentThumbnail(attachment: preview, maxHeight: 360, identifier: "markdown.image", label: alt)
    }
}
#endif
