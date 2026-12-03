import Foundation

nonisolated struct ReleaseStage: Decodable, Equatable {
    let label: String
    let status: String
    let detail: String?
}

nonisolated struct Release: Decodable, Identifiable {
    let id: String
    let appName: String
    let pipelineName: String
    let serviceName: String
    let serviceDisplayName: String?
    let environmentName: String?
    let run: PipelineRun?
    let state: String
    let stages: [ReleaseStage]
    let readyAt: Date?
    let issue: String?

    var serviceTitle: String { serviceDisplayName ?? serviceName }
}

nonisolated struct ReleasesOverview: Decodable {
    let configured: Bool
    let releases: [Release]
}

nonisolated struct ProductionReleaseComponent: Decodable, Equatable, Identifiable {
    let name: String
    let tag: String

    var id: String { name }
}

nonisolated struct ProductionRelease: Decodable, Equatable {
    let id: String
    let status: String
    let components: [ProductionReleaseComponent]
    /// normal, qa, canary or qa-canary; nil from an older server or for a mode this app doesn't know.
    let mode: String?
    let requestedBy: String?
    let createdAt: Date?
    /// "qa" while QA tests it with players still on the old version, "canary" while part of the players are on it.
    let gate: String?
    /// When it rolls back by itself unless someone passes the gate.
    let gateUntil: Date?
    let qaPassedBy: String?
    let canaryPassedBy: String?
    let decision: String?
    let decidedBy: String?
    /// What can be decided now: approve, promote, rollback.
    let choices: [String]?

    /// At a gate, and nobody has decided yet.
    var isWaiting: Bool { gate != nil && decision == nil }

    var allowed: [String] { decision == nil ? choices ?? [] : [] }

    /// Whether part of the players get it first; an unknown mode may, so it counts as one that does.
    var passesCanary: Bool { mode != "normal" && mode != "qa" }

    /// How the release goes out, in plain words.
    var modeTitle: String {
        switch mode {
        case "normal": "Normal: everyone at once"
        case "qa": "QA first, then everyone"
        case "canary": "Part of the players first"
        case "qa-canary": "QA, then part of the players"
        default: "Unknown"
        }
    }

    /// What the release waits for, for cards and the Lock Screen.
    var gateTitle: String { gate == "qa" ? "Release ready for QA" : "Release on part of the players" }

    /// Where the release is, in plain words.
    var outcome: String {
        switch status {
        case "PREPARING": "Preparing"
        case "STARTED": "Starting new versions"
        case "QA": "Waiting for QA"
        case "SWITCH": passesCanary ? "Moving part of the players" : "Moving everyone"
        case "CANARY": "On part of the players"
        case "PROMOTE": "Moving everyone"
        case "SUCCEEDED": "Live"
        case "ABORT": "Rolling back"
        case "ROLLED_BACK": "Rolled back"
        case "FAILED": "Failed"
        case "SUPERSEDED": "Replaced by a newer release"
        default: status.sentenceCased
        }
    }

    /// Who passed the gates and who decided, such as "QA approved by ada · Promoted by bo".
    var decisions: String? {
        let pending = ["APPROVE": "Approved", "PROMOTE": "Promoted", "ROLLBACK": "Rolled back"]
        let parts = [
            qaPassedBy.map { "QA approved by \($0)" },
            canaryPassedBy.map { "Promoted by \($0)" },
            decision.map { "\(pending[$0] ?? $0.sentenceCased)\(decidedBy.map { " by \($0)" } ?? "")" },
        ].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}

/// The production release page: not set up here, or the releases in progress, one per component at most.
nonisolated enum ProductionReleasesView: Decodable {
    case notSetUp
    case ready(releases: [ProductionRelease])

    private enum Keys: String, CodingKey { case ready, releases, current }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: Keys.self)
        guard try container.decode(Bool.self, forKey: .ready) else {
            self = .notSetUp
            return
        }
        // An older server sends the one release in progress as current.
        if let releases = try container.decodeIfPresent([ProductionRelease].self, forKey: .releases) {
            self = .ready(releases: releases)
        } else {
            self = .ready(releases: [try container.decodeIfPresent(ProductionRelease.self, forKey: .current)].compactMap { $0 })
        }
    }

    /// The release waiting at a gate that rolls back soonest, if any.
    var mostUrgent: ProductionRelease? {
        guard case .ready(let releases) = self else { return nil }
        return releases.filter(\.isWaiting).min { ($0.gateUntil ?? .distantFuture) < ($1.gateUntil ?? .distantFuture) }
    }
}

nonisolated struct ProductionReleaseDecisionResult: Decodable {
    let releaseId: String
    let decision: String
}
