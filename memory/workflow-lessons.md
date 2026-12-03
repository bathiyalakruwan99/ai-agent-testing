# Workflow lessons

### PRD references must be item ids, never section numbers
In the first three plan runs (2026-12-01 13:39, 13:43, 13:47 UTC) the requirement analyst cited non-functional notes
as `Section 4` or `4`, which the evaluator could not trace, so requirement accuracy failed. Fix: the PRD gives every
item an id (`FR-n`, `NFR-n`, `OP-n`) and the requirement-analysis skill requires `prdRef` to be that id. The next
three plan runs (13:53, 13:57, 14:01 UTC) used only `FR-1`..`FR-6`, `NFR-1`, `NFR-2`.
Source: local plan runs of 2026-12-01 (`01-requirements.json` of each; transcripts kept locally, not published);
seeded 2026-12-03 during repository setup; repeated (3 of 3 before, 3 of 3 after).

### One plan run is one sample
The three plan runs after the fix produced 17, 28 and 23 acceptance criteria from the same PRD (spread about 49% of
the mean). Results are reported per run and the evaluator's repeatability dimension shows the spread instead of
hiding it.
Source: local plan runs 2026-12-01 13:53, 13:57, 14:01 UTC (`01-requirements.json`); seeded 2026-12-03 during
repository setup; repeated.


### 06-defects.md needs a literal 'Defects' section heading

The defect-analyst produced a title line and one heading per defect, but no section named Defects, so the evaluator's instruction-following dimension failed. Use the exact required section names from the skill, not equivalent headings.

Source: run 2026-12-03T1639-toolshop-cart-prd, evaluation.json; accepted by Bathiya Lakruwan on 2026-12-03; observed-once
