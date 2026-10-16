# Marketplace Architecture & Payment Lifecycle

This document visualizes the exact lifecycle of an x402 request in Kurukshetra, detailing where payments are **checked**, **signed**, **guarded against replay**, **verified**, **settled**, and **validated for schema conformity**.

## 1. End-to-End Payment Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Judge
    participant Buyer as Buyer Agent
    participant Registry as Service Registry
    participant Seller as Seller API (:4021-:4024)
    participant DB as Postgres (Claims & Ledger)
    participant Fac as x402 Facilitator (x402.org)
    participant Chain as Base Sepolia (USDC Contract)

    Note over User,Buyer: 1. Task Planning & Service Discovery
    User->>Buyer: Submit Task (Budget, Concurrency)
    Buyer->>Registry: GET /services (category, max_price)
    Registry-->>Buyer: Service Listing (Price, Schemas, PayTo)

    Note over Buyer,Seller: 2. Price Check & Challenge
    Buyer->>Buyer: Reserve Budget Atomically
    Buyer->>Seller: Unpaid Request (GET /route)
    Seller-->>Buyer: HTTP 402 + PAYMENT-REQUIRED Header

    Note over Buyer: 3. Offer Validation & Signing
    critical Check 402 against Listing
        Buyer->>Buyer: Check amount <= listed price
        Buyer->>Buyer: Check payTo == listed seller
        Buyer->>Buyer: Check network == Base Sepolia & asset == USDC
    end
    alt Offer Mismatch (Overpriced / Wrong PayTo / Wrong Asset)
        Buyer->>Buyer: REFUSE, sign nothing, release budget, record ledger
    else Offer Valid
        Buyer->>Buyer: Sign EIP-3009 transfer authorization with Buyer Wallet
    end

    Note over Seller,DB: 4. Replay Guard & Claim
    Buyer->>Seller: Retry with PAYMENT-SIGNATURE Header
    Seller->>DB: INSERT INTO payment_claims (sig_hash, auth_key)
    alt Already Claimed (Replay Attempt)
        DB-->>Seller: UNIQUE constraint violation
        Seller-->>Buyer: HTTP 409 Conflict (no work, no money moved)
    else First Claim
        DB-->>Seller: OK (Claim recorded permanently)
    end

    Note over Seller,Fac: 5. Verify & Execute
    Seller->>Fac: Verify payment signature
    Fac-->>Seller: Signature Valid
    Seller->>Seller: Execute Service Handler (with timeout)
    
    Note over Seller: 6. Output Schema Validation
    critical Check Seller Own Output
        Seller->>Seller: Validate handler result against outputSchema
    end
    alt Handler Failed / Output Invalid (< 400 not met)
        Seller-->>Buyer: HTTP 4xx / 5xx (NOT CHARGED, settlement aborted)
    else Handler Succeeded (2xx)
        Seller->>Fac: Settle payment
        Fac->>Chain: Submit USDC TransferWithAuthorization transaction
        Chain-->>Fac: Confirmed Tx Hash
        Fac-->>Seller: Settled Successfully
        Seller-->>Buyer: HTTP 200 + PAYMENT-RESPONSE (Tx Hash) + Data
    end

    Note over Buyer,DB: 7. Buyer Post-Settlement Output Check
    Buyer->>Buyer: Validate received body against registry output schema
    alt Output Schema Broken (Adversarial /junk)
        Buyer->>DB: Write ledger: status='paid_output_rejected'
        Buyer->>Buyer: Lower seller reputation, discard data, re-buy from alternative
    else Output Valid
        Buyer->>DB: Write ledger: status='paid', tx_hash, latency
        Buyer->>User: Combine results & report explanation with BaseScan links
    end
```

## 2. Key Checkpoint Highlights

| Phase | Component | Action | Failure Mode / Defense |
|---|---|---|---|
| **Price Check** | Buyer Agent | Compares 402 `accepts` against registry listing | Rejects overpriced, wrong payTo, or non-Base-Sepolia tokens; signs nothing |
| **Signing** | Buyer Wallet | Signs EIP-3009 `TransferWithAuthorization` | Signed only once offer passes all 4 parameters |
| **Replay Guard** | Seller Middleware | Postgres `payment_claims` table with unique indexes | Duplicate signature or auth key returns `409 Conflict`; never settled twice |
| **Verification** | Seller + Facilitator | Facilitator verifies crypto signature & balance | Invalid signatures rejected with 402; no handler execution |
| **Settle Guard** | Seller Runner | `serve()` wrapper validates own output schema | If handler fails or schema breaks, returns 4xx/5xx; settlement never triggers |
| **Settlement** | Facilitator + Chain | Facilitator broadcasts gasless tx to Base Sepolia | Transfers exact USDC base units directly to seller's `payTo` address |
| **Output Defense** | Buyer Agent | Validates returned JSON against expected schema | Flags junk as `paid_output_rejected`, penalizes seller reputation, falls back to alternative |
