import SwiftUI

/// Rapid-fire task entry: Return adds, the keyboard stays up for the next one. The repeat button makes the
/// next task repeat.
struct AddTaskField: View {
    @Environment(AppModel.self) private var model
    let date: String
    var placeholder = "Add a task…"
    var initialValue: String?
    var autoFocus = false

    @State private var text = ""
    @State private var rule: Repeat?
    @State private var pickingRepeat = false
    @FocusState private var focused: Bool

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 12) {
                Image(systemName: "plus.circle.fill")
                    .font(.title2)
                    .foregroundStyle(Palette.accent)
                    .frame(width: 26)
                    .accessibilityHidden(true)
                TextField(placeholder, text: $text)
                    .focused($focused)
                    .submitLabel(.done)
                    .onSubmit(submit)
                    .textInputAutocapitalization(.sentences)
                    .onChange(of: text) { _, value in
                        if value.count > Limits.titleMax { text = String(value.prefix(Limits.titleMax)) }
                    }
                Button {
                    pickingRepeat = true
                } label: {
                    Image(systemName: "repeat")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(rule == nil ? Color.secondary : Palette.accent)
                        .frame(width: 32, height: 32)
                        .background(rule == nil ? Color.clear : Palette.soft(.me), in: Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(rule.map { "Repeats \(RepeatCopy.describe($0, start: date).lowercased()). Change" } ?? "Repeat")
                if !trimmed.isEmpty {
                    Button(action: submit) {
                        Image(systemName: "arrow.up.circle.fill").font(.title2).foregroundStyle(Palette.accent)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Add task")
                    .transition(.scale.combined(with: .opacity))
                }
            }
            .animation(.snappy, value: trimmed.isEmpty)
            if let rule {
                HStack(spacing: 6) {
                    Label(RepeatCopy.describe(rule, start: date), systemImage: "repeat")
                        .labelStyle(TightLabelStyle())
                        .lineLimit(1)
                    Button {
                        withAnimation { self.rule = nil }
                    } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Don't repeat")
                }
                .font(.caption.weight(.medium))
                .foregroundStyle(Palette.accent)
                .padding(.leading, 38)
            }
        }
        .padding(.vertical, 4)
        .sheet(isPresented: $pickingRepeat, onDismiss: { focused = true }) {
            RepeatEditor(anchor: date, value: rule, title: trimmed.isEmpty ? nil : trimmed) { rule = $0 }
        }
        .onAppear {
            if let initialValue, text.isEmpty { text = initialValue }
            if autoFocus { focused = true }
        }
    }

    private func submit() {
        guard !trimmed.isEmpty else { return }
        model.addTask(date: date, title: trimmed, repeat: rule)
        text = ""
        rule = nil
        // Keep the keyboard up for the next task.
        Task { focused = true }
    }
}
