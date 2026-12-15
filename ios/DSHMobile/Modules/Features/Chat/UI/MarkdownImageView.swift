#if os(iOS)
import DSHDesign
import SwiftUI
import UIKit

/// One official Markdown image whose destination is an absolute file path on
/// the DSH Host. Desktop and Web read that path directly; the phone reads the
/// same path through the existing Host file API and caches the decoded image
/// with the session's other images.
struct MarkdownImageView: View {
    let source: String
    let alt: String

    @Environment(AttachmentImages.self) private var images
    @State private var image: UIImage?
    @State private var failure: String?
    @State private var preview: Preview?

    private struct Preview: Identifiable {
        let id = UUID()
        let image: UIImage
        let label: String
    }

    private var label: String {
        alt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? String(localized: "图片")
            : alt
    }

    var body: some View {
        content
            .task(id: source) { await load() }
            .fullScreenCover(item: $preview) { item in
                ImagePreview(image: item.image, label: item.label)
            }
    }

    @ViewBuilder
    private var content: some View {
        if let image {
            Button {
                preview = Preview(image: image, label: label)
            } label: {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: .infinity, maxHeight: 360, alignment: .leading)
                    .clipShape(RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                            .strokeBorder(DSHTheme.border2, lineWidth: 0.5)
                    }
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("markdown.image")
            .accessibilityLabel(label)
            .accessibilityHint("打开查看大图")
        } else if let failure {
            Button {
                Task { await load(force: true) }
            } label: {
                VStack(alignment: .leading, spacing: DSHTheme.Spacing.hairline) {
                    HStack(spacing: DSHTheme.Spacing.tight) {
                        Image(systemName: "photo.badge.exclamationmark")
                        Text("图片加载失败")
                            .font(DSHTheme.Typography.body)
                    }
                    Text(failure)
                        .font(DSHTheme.Typography.caption)
                        .foregroundStyle(DSHTheme.labelSecondary)
                    Text("点按重试")
                        .font(DSHTheme.Typography.caption)
                        .foregroundStyle(DSHTheme.brand)
                }
                .foregroundStyle(DSHTheme.labelPrimary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(DSHTheme.Spacing.standard)
                .background(
                    RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                        .fill(DSHTheme.codeBackground)
                )
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("markdown.image.retry")
            .accessibilityLabel("图片加载失败，点按重试")
        } else {
            HStack(spacing: DSHTheme.Spacing.tight) {
                ProgressView()
                Text("正在从电脑读取图片…")
                    .font(DSHTheme.Typography.caption)
                    .foregroundStyle(DSHTheme.labelSecondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(minHeight: 120, alignment: .center)
            .background(
                RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                    .fill(DSHTheme.codeBackground)
            )
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("正在从电脑读取图片")
            .accessibilityIdentifier("markdown.image.loading")
        }
    }

    @MainActor
    private func load(force: Bool = false) async {
        if !force, let cached = images.cachedHostFileImage(source) {
            image = cached
            failure = nil
            return
        }
        image = nil
        failure = nil
        do {
            let loaded = try await images.loadHostFileImage(source)
            guard !Task.isCancelled else { return }
            image = loaded
        } catch is CancellationError {
            // The row went away; no state to update.
        } catch {
            guard !Task.isCancelled else { return }
            failure = error.localizedDescription
        }
    }
}
#endif
