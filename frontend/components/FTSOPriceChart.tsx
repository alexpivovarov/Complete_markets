"use client";

import { useEffect, useState } from "react";
import { Line } from "react-chartjs-2";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from "chart.js";
import { fetchFTSOPriceHistory, fetchFTSOPrice } from "@/lib/ftso";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

interface FTSOPriceChartProps {
    feedId: string;
    targetPrice: string;
    assetSymbol: string;
}

export default function FTSOPriceChart({ feedId, targetPrice, assetSymbol }: FTSOPriceChartProps) {
    const [priceData, setPriceData] = useState<{ timestamp: number; price: number }[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

    useEffect(() => {
        const loadPriceData = async () => {
            try {
                setLoading(true);
                setError(null);

                // Fetch real FTSO price history
                const data = await fetchFTSOPriceHistory(assetSymbol, 24);

                if (data && data.length > 0) {
                    setPriceData(data);
                } else {
                    // Fallback to mock data if FTSO fetch fails
                    console.warn("FTSO data fetch failed, using mock data");
                    const mockData = generateMockData();
                    setPriceData(mockData);
                }
            } catch (err) {
                console.error("Error loading FTSO price data:", err);
                setError("Failed to load price data");
                // Fallback to mock data on error
                const mockData = generateMockData();
                setPriceData(mockData);
            } finally {
                setLoading(false);
            }
        };

        // Helper function for mock data fallback
        const generateMockData = () => {
            const now = Date.now();
            const data = [];
            const basePrice = parseFloat(targetPrice) || 50000;

            for (let i = 30; i >= 0; i--) {
                const timestamp = now - i * 60 * 60 * 1000; // Hourly data for last 30 hours
                const randomVariation = (Math.random() - 0.5) * basePrice * 0.1; // ±10% variation
                data.push({
                    timestamp,
                    price: basePrice + randomVariation,
                });
            }
            return data;
        };

        // Initial load
        loadPriceData();

        // Set up polling for real-time updates every 10 seconds
        const pollInterval = setInterval(async () => {
            try {
                const currentPrice = await fetchFTSOPrice(assetSymbol);

                if (currentPrice) {
                    setPriceData((prevData) => {
                        // Add new price point and keep last 30 data points
                        const newData = [
                            ...prevData,
                            {
                                timestamp: currentPrice.timestamp,
                                price: currentPrice.value,
                            },
                        ];

                        // Keep only the most recent 30 points for performance
                        return newData.slice(-30);
                    });
                    setLastUpdate(new Date());
                }
            } catch (err) {
                console.error("Error polling FTSO price:", err);
                // Continue with existing data on error
            }
        }, 10000); // Poll every 10 seconds

        // Cleanup interval on unmount
        return () => clearInterval(pollInterval);
    }, [feedId, targetPrice, assetSymbol]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <span className="loading loading-spinner loading-lg"></span>
            </div>
        );
    }

    const chartData = {
        labels: priceData.map((d) =>
            new Date(d.timestamp).toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
            })
        ),
        datasets: [
            {
                label: `${assetSymbol}/USD Price`,
                data: priceData.map((d) => d.price),
                borderColor: "#191919",
                backgroundColor: "rgba(25, 25, 25, 0.1)",
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 4,
                borderWidth: 2,
            },
            {
                label: "Target Price",
                data: priceData.map(() => parseFloat(targetPrice)),
                borderColor: "#E62058",
                backgroundColor: "transparent",
                borderDash: [5, 5],
                pointRadius: 0,
                borderWidth: 2,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 750, // Smooth animation when new data arrives
        },
        plugins: {
            legend: {
                display: true,
                position: "top" as const,
                labels: {
                    usePointStyle: true,
                    padding: 15,
                    font: {
                        size: 12,
                        family: "system-ui",
                    },
                },
            },
            tooltip: {
                mode: "index" as const,
                intersect: false,
                backgroundColor: "rgba(0, 0, 0, 0.8)",
                padding: 12,
                titleFont: {
                    size: 13,
                },
                bodyFont: {
                    size: 12,
                },
                callbacks: {
                    label: function (context: any) {
                        let label = context.dataset.label || "";
                        if (label) {
                            label += ": ";
                        }
                        label +=
                            "$" +
                            context.parsed.y.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            });
                        return label;
                    },
                },
            },
        },
        scales: {
            x: {
                grid: {
                    display: false,
                },
                ticks: {
                    maxRotation: 0,
                    autoSkipPadding: 20,
                    font: {
                        size: 11,
                    },
                },
            },
            y: {
                grid: {
                    color: "rgba(0, 0, 0, 0.05)",
                },
                ticks: {
                    callback: function (value: any) {
                        return "$" + value.toLocaleString("en-US");
                    },
                    font: {
                        size: 11,
                    },
                },
            },
        },
        interaction: {
            mode: "nearest" as const,
            axis: "x" as const,
            intersect: false,
        },
    };

    return (
        <div className="relative">
            {error && (
                <div className="absolute top-0 right-0 text-xs text-gray-500 bg-yellow-50 px-2 py-1 rounded">
                    Using mock data
                </div>
            )}
            <div className="absolute top-0 right-0 text-xs text-gray-400 px-2 py-1">
                <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-1 animate-pulse"></span>
                Live • Updated {lastUpdate.toLocaleTimeString()}
            </div>
            <div className="h-64 mt-6">
                <Line data={chartData} options={options} />
            </div>
        </div>
    );
}
