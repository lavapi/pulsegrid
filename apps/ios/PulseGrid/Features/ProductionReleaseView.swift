import SwiftUI

/// The production releases in progress: approved after QA, promoted to everyone or rolled back from the phone.
struct ProductionReleaseView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        Loaded(id: "production") {
            try await app.api.get("production-releases/current") as ProductionReleasesView
        } content: { view, reload in
            switch view {
            case .notSetUp:
                ContentUnavailableView("Not set up here", systemImage: "shippingbox", description: Text("Production releases are decided in the project that runs them."))
            case .ready(let releases) where releases.isEmpty:
                ContentUnavailableView("No release in progress", systemImage: "checkmark.seal", description: Text("You'll get a notification when one is waiting for you."))
                    .refreshable { await reload() }
            case .ready(let releases):
                CurrentReleases(releases: releases, reload: reload)
            }
        }
        .navigationTitle("Production")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                NavigationLink { ProductionReleaseHistoryView() } label: { Label("History", systemImage: "clock.arrow.circlepath") }
            }
        }
    }
}

/// The last production releases, with who approved, promoted or rolled each back.
struct ProductionReleaseHistoryView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        Loaded(id: "production-history") {
            try await app.api.get("production-releases/history") as [ProductionRelease]
        } content: { releases, reload in
            List {
                if releases.isEmpty { Text("No production releases yet").foregroundStyle(.secondary) }
                ForEach(releases, id: \.id) { release in
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text(release.id).font(.body.weight(.medium)).lineLimit(1)
                            Spacer()
                            StatusBadge(text: release.outcome, tone: release.outcomeTone)
                        }
                        Text(release.components.map { "\($0.name) \($0.tag)" }.joined(separator: ", ")).font(.caption).lineLimit(2)
                        Text([release.decisions ?? release.requestedBy, release.createdAt?.formatted(date: .abbreviated, time: .shortened)].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            .refreshable { await reload() }
        }
        .navigationTitle("Release history")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct CurrentReleases: View {
    @Environment(AppModel.self) private var app
    let releases: [ProductionRelease]
    let reload: () async -> Void
    @State private var confirming: (release: ProductionRelease, choice: String)?
    @State private var deciding = false

    var body: some View {
        List {
            ForEach(releases, id: \.id) { release in
                Section(release.components.map(\.name).joined(separator: ", ")) {
                    LabeledContent("Status") { StatusBadge(text: release.outcome, tone: release.outcomeTone) }
                    LabeledContent("Mode", value: release.modeTitle)
                    if release.isWaiting, let deadline = release.gateUntil, deadline > .now {
                        LabeledContent("Rolls back by itself in") {
                            Text(timerInterval: Date.now...deadline, countsDown: true).monospacedDigit()
                        }
                    }
                    if release.gate == "qa" {
                        Text("Test it with the X-Release-Test header and the release token; players are still on the current version.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    ForEach(release.components) { component in
                        LabeledContent(component.name, value: component.tag).font(.callout.monospaced())
                    }
                    if let decisions = release.decisions { LabeledContent("Decisions", value: decisions) }
                    if let requestedBy = release.requestedBy { LabeledContent("Requested by", value: requestedBy) }
                    LabeledContent("Release", value: release.id).font(.caption)
                    ForEach(release.allowed, id: \.self) { choice in
                        Button(Self.label(choice, release), role: choice == "rollback" ? .destructive : nil) {
                            confirming = (release, choice)
                        }
                        .disabled(deciding)
                    }
                }
            }
        }
        .refreshable { await reload() }
        .confirmationDialog(
            confirming.map { "\(Self.label($0.choice, $0.release))?" } ?? "",
            isPresented: Binding(get: { confirming != nil }, set: { if !$0 { confirming = nil } }),
            titleVisibility: .visible
        ) {
            if let pending = confirming {
                Button(Self.label(pending.choice, pending.release), role: pending.choice == "rollback" ? .destructive : nil) {
                    Task { await decide(pending.choice, pending.release) }
                }
            }
        } message: {
            if let pending = confirming { Text(Self.consequence(pending.choice, pending.release)) }
        }
    }

    private static func label(_ choice: String, _ release: ProductionRelease) -> String {
        switch choice {
        case "approve": "Approve"
        case "promote": "Promote to everyone"
        default: release.gate == "qa" ? "Reject" : "Roll back"
        }
    }

    private static func consequence(_ choice: String, _ release: ProductionRelease) -> String {
        switch choice {
        case "approve":
            release.passesCanary
                ? "QA passed. Part of the players move to it; the rest stay on the current version until someone promotes it."
                : "QA passed. Every player moves to it."
        case "promote": "Every player moves to it; the old version is retired after the bake."
        default: release.gate == "qa" ? "The new version is removed; players never see it." : "Every player goes back to the old version."
        }
    }

    private func decide(_ choice: String, _ release: ProductionRelease) async {
        deciding = true
        defer { deciding = false }
        struct Decision: Encodable { let decision: String; let releaseId: String }
        do {
            let _: ProductionReleaseDecisionResult = try await app.api.post("production-releases/decide", body: Decision(decision: choice, releaseId: release.id))
            await reload()
        } catch {
            app.show(error)
        }
    }
}
