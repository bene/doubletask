import SwiftUI
import UIKit

/// "DoubleTask" in the share sheet: shared text or a link becomes a task for today or tomorrow.
final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        // Navigation titles in the brand typeface, as in the app.
        let navigationBar = UINavigationBar.appearance()
        navigationBar.titleTextAttributes = [.font: BrandFont.uiFont(17, .bold, relativeTo: .headline)]

        let root = ShareView(model: model, close: { [weak self] in self?.close(added: $0) })
        let host = UIHostingController(rootView: root)
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)

        let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
        Task { await model.load(items) }
    }

    private func close(added: Bool) {
        if added {
            extensionContext?.completeRequest(returningItems: nil)
        } else {
            extensionContext?.cancelRequest(withError: CocoaError(.userCancelled))
        }
    }
}

struct ShareView: View {
    @Bindable var model: ShareModel
    /// Closes the sheet; true when something was added (or saved for later).
    let close: (Bool) -> Void
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Group {
                switch model.phase {
                case .signedOut: signedOut
                case .savedOffline: savedOffline
                case .editing, .saving: form
                }
            }
            .background { Palette.background.ignoresSafeArea() }
            .navigationTitle("Add to DoubleTask")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
        }
        .tint(Palette.accent)
        .onChange(of: model.phase) { _, phase in
            if phase != .editing { focused = false }
        }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        switch model.phase {
        case .editing, .saving:
            ToolbarItem(placement: .cancellationAction) {
                Button(role: .cancel) { close(false) }
                    .disabled(model.phase == .saving)
            }
            ToolbarItem(placement: .confirmationAction) {
                if model.phase == .saving {
                    ProgressView()
                } else {
                    Button("Add", systemImage: "checkmark", role: .confirm) { add() }
                        .disabled(!model.canSave)
                }
            }
        case .savedOffline:
            ToolbarItem(placement: .confirmationAction) {
                Button("Done", systemImage: "checkmark", role: .confirm) { close(true) }
            }
        case .signedOut:
            ToolbarItem(placement: .cancellationAction) {
                Button(role: .close) { close(false) }
            }
        }
    }

    private var form: some View {
        Form {
            Section {
                TextField("What do you want to get done?", text: $model.title, axis: .vertical)
                    .lineLimit(2...6)
                    .focused($focused)
                    .submitLabel(.done)
                    .onChange(of: model.title) { _, value in
                        // Return adds, as in the app's task field.
                        if value.contains("\n") {
                            model.title = value.replacingOccurrences(of: "\n", with: "")
                            add()
                        } else if value.count > Limits.titleMax {
                            model.title = String(value.prefix(Limits.titleMax))
                        }
                    }
                    .listRowBackground(Palette.surface)
            } footer: {
                if model.title.count > Limits.titleMax - 20 {
                    Text("\(model.title.count) of \(Limits.titleMax) characters")
                        .monospacedDigit()
                }
            }

            Section {
                Picker("Day", selection: $model.day.animation()) {
                    Text("Today").tag(ShareModel.Day.today)
                    Text("Tomorrow").tag(ShareModel.Day.tomorrow)
                }
                .pickerStyle(.segmented)
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } footer: {
                VStack(alignment: .leading, spacing: 8) {
                    Label(model.note.text, systemImage: model.note.symbol)
                        .contentTransition(.opacity)
                    if let error = model.error {
                        Label(error, systemImage: "exclamationmark.triangle.fill")
                            .foregroundStyle(.red)
                    }
                }
                .padding(.top, 6)
            }
        }
        .scrollContentBackground(.hidden)
        .disabled(model.phase == .saving)
        .onAppear { focused = true }
    }

    private var savedOffline: some View {
        ContentUnavailableView {
            Label("Saved for later", systemImage: "icloud.and.arrow.up")
        } description: {
            Text("You're offline, so “\(model.trimmed)” waits on this device. It shows up in DoubleTask the next time you open the app, and syncs once you're back online.")
        }
    }

    private var signedOut: some View {
        ContentUnavailableView {
            Label {
                Text("Sign in to DoubleTask")
            } icon: {
                LogoMark().frame(width: 56, height: 56)
            }
        } description: {
            Text("Open DoubleTask and sign in, then share again.")
        }
    }

    private func add() {
        Task {
            if await model.save() {
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                close(true)
            } else if model.phase == .editing {
                UINotificationFeedbackGenerator().notificationOccurred(.error)
            }
        }
    }
}
