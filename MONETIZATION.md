# Monetization Strategy for Idle Hero: Rosa

## Recommended Model: Free + Optional Real Money Astral Purchases

This game has an **excellent** built-in hook for monetization through the existing **Astral Shop** and Prestige system.

### Core Idea
- The game stays **free to play**.
- Players can earn Astral Essence through normal gameplay (Prestige).
- Players can also **buy** Astral Essence with real money for convenience / faster progression.
- All purchases are permanent and carry over Prestiges.

### Why This Works Well
- The progression fantasy (permanent power) is already there.
- Prestige + Astral Shop creates natural "I want more power" moments.
- Low friction compared to gacha or battle passes.

---

## Current Implementation Status

- [x] Added "Support the Developer" section in Settings
- [x] Added "Buy Astral Essence" modal with pricing tiers
- [x] Added ❤️ Support button in the top bar
- [ ] Connect real payment provider (Stripe / itch.io / Paddle)
- [ ] Add purchase verification (requires backend or platform)
- [ ] Add cosmetic rewards for supporters
- [ ] Platform-specific builds (itch.io, Steam, Poki, etc.)

---

## Suggested Pricing Tiers (Current)

| Astral Essence | Price (USD) | Bonus     | Notes                     |
|----------------|-------------|-----------|---------------------------|
| 500            | $4.99       | -         | Small pack                |
| 1,200          | $9.99       | +20%      | Most popular              |
| 3,000          | $19.99      | +50%      | Good value                |
| 8,000          | $49.99      | +60%      | Whale / big spender pack  |

---

## Platform Recommendations (Ranked)

| Platform       | Difficulty | Revenue Potential | Recommendation                  |
|----------------|------------|-------------------|---------------------------------|
| **itch.io**    | Very Easy  | Medium            | Start here (Pay what you want + paid version) |
| **Poki / CrazyGames** | Medium | High (ads)     | Best for browser reach + ad revenue |
| **Steam**      | Hard       | Very High         | Desktop version + achievements  |
| **Direct (Stripe)** | Medium-Hard | High         | Highest cut, but more work      |
| **Patreon / Ko-fi** | Easy   | Low-Medium        | Good for ongoing support        |

---

## Technical Requirements for Real Money

To accept real payments safely, you will eventually need:

1. **User accounts** (Supabase Auth is already partially set up)
2. **Backend** to verify purchases (or use a platform like itch.io/Steam that handles it)
3. **Server-side** granting of Astral Essence after successful payment
4. **Anti-cheat** (currently very easy to cheat with ?dev mode)

**Short-term workaround (while building payment system):**
- Sell the game itself on itch.io (one-time purchase)
- Offer cosmetic rewards or early access for supporters via Ko-fi/Patreon

---

## Next Steps (Prioritized)

1. **Short term (1-2 weeks)**
   - Upload current version to itch.io as "Name Your Own Price"
   - Add a nice "Support" page / credits
   - Make the Astral Shop show some items as "Premium Only" (visual only for now)

2. **Medium term**
   - Set up Stripe or use itch.io payments
   - Add basic purchase flow + backend verification
   - Add a few exclusive supporter cosmetics

3. **Long term**
   - Full account system + cloud purchases
   - Steam release
   - Ad-supported version for maximum reach (Poki/CrazyGames)

---

## Important Notes

- Supabase anon keys are public by nature. Real money features will require proper user authentication + backend validation.
- Consider disabling or heavily hiding the debug console (`?dev`) in production builds.
- Be transparent with players about what is earnable vs. paid.

Good luck! The foundation is already quite strong for monetization.
