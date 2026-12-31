# Pending owner actions

Things only the owner can do. Deadline: **31 December 2026, 10:15 am EST**.

- [ ] **Publish the code.** Create an empty public GitHub repository named `chaosoffice` (no README, no license), then push `main`. The Vercel project and its private Blob store follow from that.
- [ ] **Create a free Gemini API key** at Google AI Studio and set `GEMINI_API_KEY` and `GEMINI_MODEL` in Vercel. Without them the live app can only run the fixed rules, because the local model is not reachable from the internet. Do not attach billing.
- [ ] **Register for the hackathon on Devpost** and confirm eligibility: student, of age, not in an excluded region.
- [ ] **Approve demo video production.** `DEFERRED — AWAITING EXPLICIT USER APPROVAL`. The video is a required deliverable.
- [ ] **Submit on Devpost** after a final review.

Optional:

- [ ] Restart the laptop. The NVIDIA card reports error 43, so the local model runs on the processor and is slow.
- [ ] Supabase instead of Vercel Blob: create a free project, apply `supabase/migrations`, set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
