import SwiftUI
import UIKit

/// In-app banners: buddy activity, undo after removing a task, confirmations and errors.
@Observable final class ToastCenter {
    struct Toast: Identifiable, Equatable {
        enum Style { case info, success, warning, error }

        struct Action {
            let label: String
            let perform: () -> Void
        }

        let id = UUID()
        var icon: Icon
        var title: String
        var message: String?
        var style: Style = .info
        var action: Action?
        var duration: Duration = .seconds(4)

        static func == (a: Toast, b: Toast) -> Bool { a.id == b.id }
    }

    enum Icon {
        case symbol(String)
        case emoji(String)
    }

    private(set) var current: Toast?
    private var dismissal: Task<Void, Never>?

    func show(_ toast: Toast) {
        withAnimation(.spring(duration: 0.4, bounce: 0.25)) { current = toast }
        dismissal?.cancel()
        let id = toast.id
        dismissal = Task { [weak self] in
            try? await Task.sleep(for: toast.duration)
            guard !Task.isCancelled else { return }
            self?.dismiss(id)
        }
    }

    func show(_ title: String, message: String? = nil, symbol: String = "info.circle.fill", style: Toast.Style = .info) {
        show(Toast(icon: .symbol(symbol), title: title, message: message, style: style))
    }

    func success(_ title: String, message: String? = nil) {
        show(title, message: message, symbol: "checkmark.circle.fill", style: .success)
    }

    func warning(_ title: String, message: String? = nil) {
        show(title, message: message, symbol: "exclamationmark.circle.fill", style: .warning)
    }

    func error(_ error: Error) {
        show(Toast(icon: .symbol("exclamationmark.triangle.fill"), title: error.localizedDescription, style: .error, duration: .seconds(5)))
        Haptics.warning()
    }

    func dismiss(_ id: UUID? = nil) {
        guard id == nil || current?.id == id else { return }
        withAnimation(.easeOut(duration: 0.25)) { current = nil }
    }
}

enum Haptics {
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func soft() { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
}
