import hre, { ethers } from "hardhat";
import { toUtf8HexString, sleep } from "./core";
import { getContractAddressByName, getFlareSystemsManager, getFdcHub } from "./getters";
import { IFlareSystemsManagerInstance, IFdcRequestFeeConfigurationsInstance } from "../../typechain-types";

const FdcRequestFeeConfigurations = artifacts.require("IFdcRequestFeeConfigurations");

export async function getFdcRequestFee(abiEncodedRequest: string) {
    const fdcRequestFeeConfigurationsAddress: string = await getContractAddressByName("FdcRequestFeeConfigurations");
    const fdcRequestFeeConfigurations: IFdcRequestFeeConfigurationsInstance = await FdcRequestFeeConfigurations.at(
        fdcRequestFeeConfigurationsAddress
    );
    return await fdcRequestFeeConfigurations.getRequestFee(abiEncodedRequest);
}

export async function prepareAttestationRequestBase(
    url: string,
    apiKey: string,
    attestationTypeBase: string,
    sourceIdBase: string,
    requestBody: any
) {
    console.log("Url:", url, "\n");
    const attestationType = toUtf8HexString(attestationTypeBase);
    const sourceId = toUtf8HexString(sourceIdBase);

    const request = {
        attestationType: attestationType,
        sourceId: sourceId,
        requestBody: requestBody,
    };
    console.log("Prepared request:\n", request, "\n");

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "X-API-KEY": apiKey,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
    });
    if (response.status !== 200) {
        throw new Error(`Response status is not OK, status ${response.status} ${response.statusText}\n`);
    }
    console.log("Response status is OK\n");

    return await response.json();
}

export async function calculateRoundId(transaction: any) {
    const blockNumber = transaction.receipt.blockNumber;
    const block = await ethers.provider.getBlock(blockNumber);
    const blockTimestamp = BigInt(block.timestamp);

    const flareSystemsManager: IFlareSystemsManagerInstance = await getFlareSystemsManager();
    const firsVotingRoundStartTs = BigInt(await flareSystemsManager.firstVotingRoundStartTs());
    const votingEpochDurationSeconds = BigInt(await flareSystemsManager.votingEpochDurationSeconds());

    console.log("Block timestamp:", blockTimestamp, "\n");
    console.log("First voting round start ts:", firsVotingRoundStartTs, "\n");
    console.log("Voting epoch duration seconds:", votingEpochDurationSeconds, "\n");

    const roundId = Number((blockTimestamp - firsVotingRoundStartTs) / votingEpochDurationSeconds);
    console.log("Calculated round id:", roundId, "\n");
    console.log("Received round id:", Number(await flareSystemsManager.getCurrentVotingEpochId()), "\n");
    return roundId;
}

export async function submitAttestationRequest(abiEncodedRequest: string) {
    const fdcHub = await getFdcHub();

    const requestFee = await getFdcRequestFee(abiEncodedRequest);

    const transaction = await fdcHub.requestAttestation(abiEncodedRequest, {
        value: requestFee,
    });
    console.log("Submitted request:", transaction.tx, "\n");

    const roundId = await calculateRoundId(transaction);
    console.log(
        `Check round progress at: https://${hre.network.name}-systems-explorer.flare.rocks/voting-round/${roundId}?tab=fdc\n`
    );
    return roundId;
}

export async function postRequestToDALayer(
    url: string,
    request: any,
    watchStatus: boolean = false,
    apiKey?: string,
    attemptNumber?: number
) {
    const headers: Record<string, string> = {
        "Content-Type": "application/json",
        accept: "application/json",
    };

    // Always add API key (testnet uses public key)
    const finalApiKey = apiKey || "00000000-0000-0000-0000-000000000000";
    headers["x-api-key"] = finalApiKey;

    // Log request details for debugging
    if (attemptNumber !== undefined) {
        console.log(`\n📡 DA Layer Request (Attempt ${attemptNumber}):`);
        console.log(`   URL: ${url}`);
        console.log(`   Headers: x-api-key=${finalApiKey.substring(0, 8)}...`);
        console.log(`   Round ID: ${request.votingRoundId}`);
        console.log(`   Request Bytes: ${request.requestBytes.substring(0, 50)}...`);
    }

    const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(request),
    });

    // Log response details
    const responseText = await response.text();
    let responseBody: any = {};
    try {
        responseBody = JSON.parse(responseText);
    } catch {
        responseBody = { raw: responseText.substring(0, 200), error: "Invalid JSON" };
    }

    if (attemptNumber !== undefined) {
        console.log(`   HTTP Status: ${response.status} ${response.statusText}`);
        // Log key fields from response
        if (responseBody.response) {
            console.log(`   ✅ Proof found! (response.response_hex exists)`);
        } else if (responseBody.error) {
            console.log(`   ❌ Error: ${responseBody.error}`);
        } else {
            console.log(`   Response: ${JSON.stringify(responseBody).substring(0, 200)}...`);
        }
    }

    // Always check status - if not 200, handle appropriately
    if (response.status !== 200) {
        if (watchStatus) {
            throw new Error(
                `Response status is not OK, status ${response.status} ${response.statusText}\n` +
                    `Response body: ${responseText.substring(0, 200)}\n`
            );
        } else {
            // For non-watchStatus, return response with status for debugging
            return { ...responseBody, status: response.status };
        }
    }

    if (watchStatus) {
        console.log("✅ Response status is OK\n");
    }

    // Parse and return JSON (includes status for debugging)
    return { ...responseBody, status: response.status };
}

export async function retrieveDataAndProofBase(
    url: string,
    abiEncodedRequest: string,
    roundId: number,
    apiKey?: string,
    maxWaitMinutes: number = 45,
    tryAdjacentRounds: boolean = true
) {
    console.log("🔍 Polling DA Layer for proof...");
    console.log(`   Round ID: ${roundId}`);
    console.log(`   Max wait time: ${maxWaitMinutes} minutes`);
    console.log(
        `   Request bytes: ${abiEncodedRequest.substring(0, 50)}...${abiEncodedRequest.substring(abiEncodedRequest.length - 20)}\n`
    );

    const request = {
        votingRoundId: roundId,
        requestBytes: abiEncodedRequest, // Use exact bytes from prepareRequest
    };

    const startTime = Date.now();
    const maxWaitMs = maxWaitMinutes * 60 * 1000;
    let attemptNumber = 1;
    let sleepDuration = 5000; // Start with 5 seconds
    const maxSleepDuration = 60000; // Cap at 60 seconds
    let triedAdjacentRounds = false;

    // Poll DA layer directly - don't check on-chain finalization separately
    while (true) {
        // Check timeout
        const elapsed = Date.now() - startTime;
        if (elapsed > maxWaitMs) {
            throw new Error(
                `⏱️  Timeout: Proof not available after ${maxWaitMinutes} minutes. ` +
                    `Round may need more time or there may be an issue.`
            );
        }

        // Poll DA layer
        const proof = await postRequestToDALayer(url, request, false, apiKey, attemptNumber);

        // Check if proof is ready - 200 with response_hex/proof means SUCCESS
        // DA layer -raw endpoint returns { response_hex: "...", proof: [...] }
        // DA layer non-raw endpoint returns { response: {...}, proof: [...] }
        const hasProof =
            proof.status === 200 &&
            proof.proof &&
            Array.isArray(proof.proof) &&
            proof.proof.length > 0 &&
            (proof.response_hex !== undefined || proof.response !== undefined);

        if (hasProof) {
            console.log(`\n✅ Proof found after ${Math.round(elapsed / 1000)} seconds!`);
            console.log(`   Total attempts: ${attemptNumber}`);
            console.log(`   Round ID: ${roundId}`);
            console.log(`   Proof array length: ${proof.proof.length}`);
            if (proof.response_hex) {
                console.log(`   Response hex present: ✅ (raw endpoint)`);
            } else if (proof.response) {
                console.log(`   Response object present: ✅ (non-raw endpoint)`);
            }
            // IMMEDIATELY return - don't continue polling or try other rounds
            return proof;
        }

        // Handle 400 "attestation request not found" as indexing delay
        // Only treat it as delay if we're still within the wait window
        const isNotFoundError = proof.status === 400 && proof.error && proof.error.includes("not found");
        const isWithinWaitWindow = elapsed < maxWaitMs;

        if (isNotFoundError && isWithinWaitWindow) {
            // Indexing delay - continue polling this round
            console.log(
                `   ⏳ Indexing delay (400 not found, attempt ${attemptNumber}). ` +
                    `Sleeping ${sleepDuration / 1000}s... (elapsed: ${Math.round(elapsed / 1000)}s)`
            );
            await sleep(sleepDuration);
            sleepDuration = Math.min(sleepDuration * 2, maxSleepDuration);
            attemptNumber++;
            continue; // Continue polling this round
        }

        // If we get 400/404 after wait window expires, or other errors
        if (isNotFoundError && !isWithinWaitWindow) {
            // Wait window expired - this round doesn't have the proof
            throw new Error(
                `⏱️  Round ${roundId}: Proof not found after ${maxWaitMinutes} minutes. ` +
                    `Indexing may be delayed or request was not submitted to this round.`
            );
        }

        // If we get 404/400 and haven't tried adjacent rounds yet, try them once
        // BUT only if we haven't gotten a 200 response yet
        if (
            tryAdjacentRounds &&
            !triedAdjacentRounds &&
            (proof.status === 404 || isNotFoundError) &&
            attemptNumber >= 3 // Try adjacent rounds after a few failed attempts
        ) {
            console.log(`\n🔍 Trying adjacent rounds (roundId might be off-by-one)...`);
            const adjacentRounds = [roundId - 1, roundId + 1, roundId + 2];
            for (const adjRound of adjacentRounds) {
                if (adjRound <= 0) continue;
                console.log(`   Trying round ${adjRound}...`);
                const adjRequest = { votingRoundId: adjRound, requestBytes: abiEncodedRequest };
                const adjProof = await postRequestToDALayer(url, adjRequest, false, apiKey);
                // Check for 200 with proof
                if (
                    adjProof.status === 200 &&
                    adjProof.proof &&
                    Array.isArray(adjProof.proof) &&
                    adjProof.proof.length > 0 &&
                    (adjProof.response_hex !== undefined || adjProof.response !== undefined)
                ) {
                    console.log(`   ✅ Found proof in round ${adjRound}!`);
                    // IMMEDIATELY return - don't try other adjacent rounds
                    return adjProof;
                }
            }
            triedAdjacentRounds = true;
            console.log(`   No proof found in adjacent rounds, continuing with round ${roundId}...\n`);
        }

        // Proof not ready yet (other status codes or missing proof) - exponential backoff
        console.log(
            `   ⏳ Proof not ready (attempt ${attemptNumber}, status ${proof.status}). ` +
                `Sleeping ${sleepDuration / 1000}s... (elapsed: ${Math.round(elapsed / 1000)}s)`
        );
        await sleep(sleepDuration);

        // Exponential backoff: 5s → 10s → 20s → 40s → 60s (cap)
        sleepDuration = Math.min(sleepDuration * 2, maxSleepDuration);
        attemptNumber++;
    }
}

export async function retrieveDataAndProofBaseWithRetry(
    url: string,
    abiEncodedRequest: string,
    roundId: number,
    attempts: number = 10,
    apiKey?: string
) {
    for (let i = 0; i < attempts; i++) {
        try {
            return await retrieveDataAndProofBase(url, abiEncodedRequest, roundId, apiKey);
        } catch (e: any) {
            console.log(e, "\n", "Remaining attempts:", attempts - i, "\n");
            await sleep(20000);
        }
    }
    throw new Error(`Failed to retrieve data and proofs after ${attempts} attempts`);
}
