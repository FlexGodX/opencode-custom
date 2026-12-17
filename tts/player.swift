// Minimal audio player for the local TTS service (macOS, AVFoundation).
// Supports pause/resume, live playback rate and stop over stdin commands:
//   nerv-player <file.wav> [rate]
// stdin: pause | resume | rate <0.5..2.0> | stop
import AVFoundation
import Foundation

final class PlayerDelegate: NSObject, AVAudioPlayerDelegate {
    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        exit(0)
    }
}

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("usage: nerv-player <wav> [rate]\n", stderr)
    exit(2)
}
let url = URL(fileURLWithPath: args[1])
let initialRate = args.count >= 3 ? (Float(args[2]) ?? 1.0) : 1.0

do {
    let player = try AVAudioPlayer(contentsOf: url)
    player.enableRate = true
    player.rate = max(0.5, min(2.0, initialRate))
    let delegate = PlayerDelegate()
    player.delegate = delegate
    if !player.prepareToPlay() {
        fputs("nerv-player: prepareToPlay failed\n", stderr)
        exit(1)
    }
    player.play()

    FileHandle.standardInput.readabilityHandler = { handle in
        let data = handle.availableData
        if data.isEmpty {
            DispatchQueue.main.async { player.stop(); exit(0) }
            return
        }
        guard let text = String(data: data, encoding: .utf8) else { return }
        for rawLine in text.split(separator: "\n") {
            let parts = rawLine.trimmingCharacters(in: .whitespaces).split(separator: " ")
            guard let cmd = parts.first else { continue }
            DispatchQueue.main.async {
                switch cmd {
                case "pause":
                    player.pause()
                case "resume":
                    if !player.isPlaying { player.play() }
                case "rate":
                    if parts.count > 1, let r = Float(parts[1]) {
                        player.rate = max(0.5, min(2.0, r))
                    }
                case "stop":
                    player.stop()
                    exit(0)
                default:
                    break
                }
            }
        }
    }
    RunLoop.main.run()
} catch {
    fputs("nerv-player: \(error)\n", stderr)
    exit(1)
}
