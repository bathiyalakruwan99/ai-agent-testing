# Interview guide

1. **How do agents hand work off?** The orchestrator passes file paths between stages. The workflow configuration lists what each stage reads, writes and must include in its output. [Workflow skill](.claude/skills/qa-workflow/SKILL.md) · [Workflow configuration](config/workflow.json)

2. **What is fictional, and what actually ran?** The cart PRD and developer handover are practice documents. The approved sample used a real browser against the public Toolshop demo. The offline tests exercise synthetic fixtures. [PRD](prd/toolshop-cart-prd.md) · [Handover](handover/toolshop-cart-prd.md) · [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md) · [Fixture builder](test/fixtures/build-run.mjs)

3. **How do you turn disagreement between the PRD and handover into coverage?** The analyst records gaps with references to both inputs. The designer targets differences and omissions, and the validator checks traceability and coverage. [Requirements](examples/2026-12-03T1639-toolshop-cart-prd/01-requirements.json) · [Test designer](.claude/agents/test-designer.md) · [Run validator](scripts/validate-run.mjs)

4. **Who decides what can run?** A human approves case IDs using the approval script. The guard blocks browser access before approval. In the sample the owner excluded TC-08 after the independent reviewer found it could never fail. [Approval script](scripts/approve.mjs) · [Guard](.claude/hooks/guard.mjs) · [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md)

5. **What proves a browser result?** The evidence procedure calls for a screenshot and exact observed text. A hook saves raw Playwright replies, and C5 checks cited files and compares quotes against the raw log. [Evidence procedure](.claude/skills/evidence-collection/SKILL.md) · [Tool log hook](.claude/hooks/tool-log.mjs) · [Run validator](scripts/validate-run.mjs)

6. **Why did the first validation fail?** The validator mishandled escaped quotes, and the screenshots were written outside the run folder because of an incorrect assumption about how MCP resolved paths. The recorded rerun of validation passed all 11 checks after the fixes. [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md) · [Initial validation](examples/2026-12-03T1639-toolshop-cart-prd/validation-before-fix.json)

7. **What happens when browser and automated results disagree?** The validator requires an explanation from defect analysis. In TC-03, the browser observation failed and the retrying automated assertion passed, so the run notes record DEF-01 as unconfirmed. [Run validator](scripts/validate-run.mjs) · [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md)

8. **How does a run change project memory?** The curator proposes lessons with run evidence. A human accepts them through a script that checks their citations. The sample shows one acceptance and two rejections. [Memory script](scripts/memory.mjs) · [Recorded decisions](examples/2026-12-03T1639-toolshop-cart-prd/10-memory-accepted.json)

9. **Where does cross-model review happen?** Opus reviews the plan authored by Sonnet. The optional cross-review script submits the approved cases and generated spec to Codex and Gemini, which both returned `needs-changes` in the sample. [Model delegation](docs/model-delegation.md) · [Cross-review summary](examples/2026-12-03T1639-toolshop-cart-prd/cross-review/summary.json)

10. **What did the evaluator learn about the workflow?** The sample reports failures for instruction following and context isolation. It leaves failure recovery and repeatability unmeasured because there was no probe and no second execute run. [Scripted evaluation](examples/2026-12-03T1639-toolshop-cart-prd/evaluation.json) · [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md)

11. **Which agent roles are available as definitions only?** Figma review, manual testing, API testing, evidence collection, regression testing and release reporting have Markdown definitions. The workflow skill records the agents it invokes in each phase. [Feature matrix](README.md#feature-matrix) · [Workflow skill](.claude/skills/qa-workflow/SKILL.md)

12. **How far can you generalise from the sample?** It covers one run against a public demo that resets hourly. The two corroborated defects are candidates against the practice PRD. CI separately exercises the offline checks. [Run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md) · [Offline CI](.github/workflows/tests.yml)
