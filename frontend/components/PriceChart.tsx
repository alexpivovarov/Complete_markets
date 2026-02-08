"use client";

import { useEffect, useRef } from "react";

interface PriceDataPoint {
    timestamp: number;
    price: number;
    date: string;
}

interface PriceChartProps {
    data: PriceDataPoint[];
    currentPrice?: number;
    targetPrice?: number;
    height?: number;
}

export default function PriceChart({ data, currentPrice, targetPrice, height = 300 }: PriceChartProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!canvasRef.current || !data || data.length === 0) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const width = canvas.width;
        const h = canvas.height;
        const padding = 40;

        // Clear canvas
        ctx.clearRect(0, 0, width, h);

        // Find min/max prices
        const prices = data.map((d) => d.price);
        const minPrice = Math.min(...prices);
        const maxPrice = Math.max(...prices);
        const priceRange = maxPrice - minPrice || 1;
        const pricePadding = priceRange * 0.1;

        // Draw grid
        ctx.strokeStyle = "#e5e7eb";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding + (h - padding * 2) * (i / 5);
            ctx.beginPath();
            ctx.moveTo(padding, y);
            ctx.lineTo(width - padding, y);
            ctx.stroke();
        }

        // Draw price line
        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 2;
        ctx.beginPath();

        data.forEach((point, index) => {
            const x = padding + ((width - padding * 2) * index) / (data.length - 1);
            const normalizedPrice = (point.price - minPrice + pricePadding) / (priceRange + pricePadding * 2);
            const y = h - padding - (h - padding * 2) * normalizedPrice;

            if (index === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });

        ctx.stroke();

        // Draw target price line if provided
        if (targetPrice && targetPrice >= minPrice - pricePadding && targetPrice <= maxPrice + pricePadding) {
            ctx.strokeStyle = "#ef4444";
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            const normalizedTarget = (targetPrice - minPrice + pricePadding) / (priceRange + pricePadding * 2);
            const targetY = h - padding - (h - padding * 2) * normalizedTarget;
            ctx.moveTo(padding, targetY);
            ctx.lineTo(width - padding, targetY);
            ctx.stroke();
            ctx.setLineDash([]);

            // Label target price
            ctx.fillStyle = "#ef4444";
            ctx.font = "12px sans-serif";
            ctx.fillText(`Target: $${targetPrice.toFixed(2)}`, width - padding - 100, targetY - 5);
        }

        // Draw current price point (without label)
        if (currentPrice && data.length > 0) {
            const lastPoint = data[data.length - 1];
            const x = width - padding;
            const normalizedCurrent = (currentPrice - minPrice + pricePadding) / (priceRange + pricePadding * 2);
            const y = h - padding - (h - padding * 2) * normalizedCurrent;

            ctx.fillStyle = "#3b82f6";
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fill();

            // No label for current price (removed per user request)
        }

        // Draw axes labels
        ctx.fillStyle = "#6b7280";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";

        // X-axis (time)
        const timeLabels = 5;
        for (let i = 0; i <= timeLabels; i++) {
            const index = Math.floor((data.length - 1) * (i / timeLabels));
            if (data[index]) {
                const x = padding + ((width - padding * 2) * i) / timeLabels;
                const date = new Date(data[index].timestamp);
                const timeStr = `${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
                ctx.fillText(timeStr, x, h - padding + 20);
            }
        }

        // Y-axis (price)
        ctx.textAlign = "right";
        for (let i = 0; i <= 5; i++) {
            const y = padding + (h - padding * 2) * (i / 5);
            const price = maxPrice - (priceRange * i) / 5;
            ctx.fillText(`$${price.toFixed(0)}`, padding - 10, y + 4);
        }
    }, [data, currentPrice, targetPrice, height]);

    if (!data || data.length === 0) {
        return (
            <div className="flex items-center justify-center h-64 bg-gray-50 rounded-lg border border-gray-200">
                <div className="text-center">
                    <p className="text-gray-500 mb-2">No price data available</p>
                    <p className="text-xs text-gray-400">FTSO data may be temporarily unavailable</p>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <canvas
                ref={canvasRef}
                width={800}
                height={height}
                className="w-full h-auto border border-gray-200 rounded-lg bg-white"
                style={{ maxWidth: "100%" }}
            />
        </div>
    );
}
