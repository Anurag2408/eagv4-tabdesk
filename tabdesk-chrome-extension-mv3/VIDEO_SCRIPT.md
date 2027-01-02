# Video script (2–3 minutes)

Before recording: use a separate Chrome profile with about 8 harmless tabs, two of them the same
page. Start the server, finish the eval, and keep the API key off screen.

1. **Intro (15 s).** Open the side panel. "TabDesk organizes my tabs. A local Python server asks
   Gemini for a plan and checks it."
2. **Streaming (30 s).** AI Triage > Stream AI Triage Plan. Point at the text arriving, then the
   "Valid JSON" line with its timing and cost.
3. **Retry (35 s).** Tick **Test retry loop** and run again. "I cut the first reply short on
   purpose. Validation fails, the exact error goes back to the model, and the second reply passes."
4. **Apply (25 s).** Review & Apply, show the tabs to be closed, then Apply Plan. Show the new groups.
5. **Results (40 s).** Open `RESULTS.md`. Compare success, valid JSON, latency and cost, then say
   which model you would choose and why.
