import SwiftUI

/// Circular completion meter. The ring's color says whose it is; the label inside stays in ink.
struct ProgressRing<Label: View>: View {
    let progress: Double
    let who: Who
    var lineWidth: CGFloat = 6
    @ViewBuilder var label: () -> Label

    var body: some View {
        ZStack {
            Circle().stroke(Palette.heat(who, level: 0), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0, min(1, progress)))
                .stroke(Palette.color(who), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .opacity(progress > 0 ? 1 : 0)
                .animation(.spring(duration: 0.7), value: progress)
            label()
        }
        .padding(lineWidth / 2)
    }
}

extension ProgressRing where Label == EmptyView {
    init(progress: Double, who: Who, lineWidth: CGFloat = 6) {
        self.init(progress: progress, who: who, lineWidth: lineWidth) { EmptyView() }
    }
}

/// The DoubleTask mark: two overlapping circles, you and your buddy, with a check where they meet.
struct LogoMark: View {
    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width, geo.size.height) / 64
            ZStack {
                Circle()
                    .fill(LinearGradient(colors: Palette.logoViolet, startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 36 * s, height: 36 * s)
                    .position(x: 24 * s, y: 32 * s)
                Circle()
                    .fill(LinearGradient(colors: Palette.logoCoral, startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 36 * s, height: 36 * s)
                    .position(x: 40 * s, y: 32 * s)
                    .opacity(0.9)
                Path { path in
                    path.move(to: CGPoint(x: 24.5 * s, y: 32.5 * s))
                    path.addLine(to: CGPoint(x: 29.5 * s, y: 37.5 * s))
                    path.addLine(to: CGPoint(x: 39.5 * s, y: 26.5 * s))
                }
                .stroke(.white, style: StrokeStyle(lineWidth: 4.5 * s, lineCap: .round, lineJoin: .round))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}
