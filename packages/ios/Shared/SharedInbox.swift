import Foundation

/// Tasks added from the share sheet while the server couldn't be reached. The share extension leaves each one
/// here, as a file in the App Group's container, and the app sends them along with its own offline changes the
/// next time it's opened. One file per task, so the app and the extension never write the same file.
nonisolated enum SharedInbox {
    struct Item: Codable, Sendable {
        /// The task's id, chosen on the device so sending it twice can't add it twice.
        let id: String
        let date: String
        let title: String
        /// Epoch milliseconds.
        let createdAt: Double
    }

    private static var directory: URL? {
        FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: SessionStore.appGroup)?
            .appending(path: "Inbox", directoryHint: .isDirectory)
    }

    static func add(_ item: Item) throws {
        guard let directory else { throw CocoaError(.fileNoSuchFile) }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try JSONEncoder().encode(item).write(to: directory.appending(path: "\(item.id).json"), options: .atomic)
    }

    /// Everything waiting, oldest first. Each item is removed as it's handed over.
    static func take() -> [Item] {
        guard let directory,
              let files = try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        else { return [] }
        let items = files.filter { $0.pathExtension == "json" }.compactMap { file -> Item? in
            defer { try? FileManager.default.removeItem(at: file) }
            return (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(Item.self, from: $0) }
        }
        return items.sorted { $0.createdAt < $1.createdAt }
    }

    /// On sign-out: whatever was shared belongs to the account that's leaving.
    static func clear() {
        guard let directory else { return }
        try? FileManager.default.removeItem(at: directory)
    }
}
