"use client";

import { Plasma } from "./Plasma";

export default function PlasmaBackground() {
    return (
        <div className="absolute inset-0 -z-10 bg-white">
            <div style={{ width: "100%", height: "100%", position: "relative", opacity: 0.7 }}>
                <Plasma
                    color="#E62058"
                    speed={1.0}
                    direction="forward"
                    scale={0.4}
                    opacity={0.7}
                    mouseInteractive={true}
                />
            </div>
        </div>
    );
}
