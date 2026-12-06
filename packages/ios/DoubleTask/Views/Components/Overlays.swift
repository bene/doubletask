import SwiftUI
import UIKit

/// The current toast, sliding in from the top like a notification banner. Swipe up to dismiss.
struct ToastOverlay: View {
    let center: ToastCenter
    @State private var drag: CGFloat = 0

    var body: some View {
        VStack {
            if let toast = center.current {
                ToastView(toast: toast) { center.dismiss(toast.id) }
                    .offset(y: min(0, drag))
                    .gesture(
                        DragGesture()
                            .onChanged { drag = $0.translation.height }
                            .onEnded { value in
                                if value.translation.height < -30 { center.dismiss(toast.id) }
                                withAnimation(.spring) { drag = 0 }
                            }
                    )
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .id(toast.id)
            }
            Spacer()
        }
        .padding(.horizontal, 12)
        .padding(.top, 4)
    }
}

private struct ToastView: View {
    let toast: ToastCenter.Toast
    let dismiss: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            icon
            VStack(alignment: .leading, spacing: 2) {
                Text(toast.title).font(.subheadline.weight(.semibold)).lineLimit(2)
                if let message = toast.message {
                    Text(message).font(.footnote).foregroundStyle(.secondary).lineLimit(2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let action = toast.action {
                Button(action.label, action: action.perform)
                    .font(.subheadline.weight(.semibold))
                    .buttonStyle(.glass)
                    .controlSize(.small)
            }
        }
        .padding(.leading, 14)
        .padding(.trailing, 10)
        .padding(.vertical, 12)
        .glassEffect(.regular, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .frame(maxWidth: 520)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isStaticText)
        .accessibilityAction(named: "Dismiss", dismiss)
    }

    @ViewBuilder private var icon: some View {
        switch toast.icon {
        case let .emoji(emoji):
            Text(emoji).font(.title2).frame(width: 30)
        case let .symbol(name):
            Image(systemName: name)
                .font(.title3)
                .foregroundStyle(color)
                .frame(width: 30)
        }
    }

    private var color: Color {
        switch toast.style {
        case .info: Palette.accent
        case .success: .green
        case .warning: .orange
        case .error: .red
        }
    }
}

/// Confetti from both sides of the screen, in the brand colors. Bump `trigger` to fire again.
struct ConfettiView: UIViewRepresentable {
    let trigger: Int

    func makeUIView(context: Context) -> ConfettiHost { ConfettiHost() }

    func updateUIView(_ view: ConfettiHost, context: Context) {
        guard trigger != context.coordinator.lastTrigger else { return }
        let first = context.coordinator.lastTrigger == nil
        context.coordinator.lastTrigger = trigger
        if !first && !UIAccessibility.isReduceMotionEnabled { view.burst() }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator {
        var lastTrigger: Int?
    }

    final class ConfettiHost: UIView {
        override init(frame: CGRect) {
            super.init(frame: frame)
            isUserInteractionEnabled = false
        }

        required init?(coder: NSCoder) { fatalError() }

        func burst() {
            let colors: [UIColor] = [UIColor(hex: 0x6D4AFF), UIColor(hex: 0xA48BFF), UIColor(hex: 0xFF8A5C), UIColor(hex: 0xFFC15C), UIColor(hex: 0x4ADE80)]
            for (x, angle) in [(0.0, -CGFloat.pi / 3), (1.0, -2 * CGFloat.pi / 3)] {
                let emitter = CAEmitterLayer()
                emitter.emitterPosition = CGPoint(x: bounds.width * x, y: bounds.height * 0.72)
                emitter.emitterShape = .point
                emitter.birthRate = 1
                emitter.emitterCells = colors.flatMap { color in
                    [Self.piece(color, angle: angle, rect: true), Self.piece(color, angle: angle, rect: false)]
                }
                layer.addSublayer(emitter)
                // A short burst, then let the pieces fall.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { emitter.birthRate = 0 }
                DispatchQueue.main.asyncAfter(deadline: .now() + 4.5) { emitter.removeFromSuperlayer() }
            }
        }

        private static func piece(_ color: UIColor, angle: CGFloat, rect: Bool) -> CAEmitterCell {
            let cell = CAEmitterCell()
            cell.contents = image(rect: rect).cgImage
            cell.color = color.cgColor
            cell.birthRate = 28
            cell.lifetime = 4
            cell.velocity = 900
            cell.velocityRange = 300
            cell.emissionLongitude = angle
            cell.emissionRange = .pi / 6
            cell.yAcceleration = 900
            cell.spin = 4
            cell.spinRange = 8
            cell.scale = 0.9
            cell.scaleRange = 0.4
            cell.alphaSpeed = -0.2
            return cell
        }

        private static func image(rect: Bool) -> UIImage {
            let size = CGSize(width: 12, height: rect ? 7 : 10)
            return UIGraphicsImageRenderer(size: size).image { context in
                UIColor.white.setFill()
                if rect {
                    context.fill(CGRect(origin: .zero, size: size))
                } else {
                    UIBezierPath(ovalIn: CGRect(x: 1, y: 0, width: 10, height: 10)).fill()
                }
            }
        }
    }
}
