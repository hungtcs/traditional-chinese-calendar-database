// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "TCCD",
    platforms: [
        .iOS(.v13),
        .macOS(.v11),
        .watchOS(.v6),
        .tvOS(.v13),
    ],
    products: [
        .library(name: "TCCD", targets: ["TCCD"]),
    ],
    targets: [
        .target(name: "TCCD"),
        .testTarget(name: "TCCDTests", dependencies: ["TCCD"]),
    ]
)
