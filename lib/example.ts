import type { AuditInput } from "./schemas";

/**
 * A realistic, deliberately messy sample visit (fictional observations) that exercises:
 * clear findings, a safety finding, thin/ambiguous notes, an "unsure" item,
 * a note that maps to no standard, and a typed photo description.
 */
export const EXAMPLE_VISIT: Omit<AuditInput, "visit_date" | "clarifications"> = {
  consultant: "Sample Consultant",
  checklist: [
    { standard_id: "CRS-01", status: "pass", note: "Greens rolling well, ball marks repaired." },
    { standard_id: "CRS-02", status: "fail", note: "Bunkers on holes 4 and 11 still had standing water; last rain was 2 days ago per the superintendent." },
    { standard_id: "CLB-01", status: "unsure", note: "" },
    { standard_id: "SAF-01", status: "fail", note: "Extinguisher by the pro shop exit: inspection tag last dated 08/2024." },
    { standard_id: "SAF-04", status: "fail", note: "Cart #17 brakes soft on test drive, cart was still in the rental line and not tagged out." },
    { standard_id: "FNB-01", status: "pass", note: "Health inspection posted (score 94). Walk-in cooler reading 38°F." },
    { standard_id: "SGN-01", status: "unsure", note: "entrance sign?" },
    { standard_id: "SVC-01", status: "pass", note: "Greeted within a minute at check-in, staff in uniform." },
    { standard_id: "SVC-02", status: "fail", note: "No starter on the first tee 8-9am; groups waited about 25 minutes past their tee time." },
  ],
  general_notes:
    "Overall the course is in decent shape and staff were friendly. Men's room floor in the clubhouse looked a little dirty. A couple of guests grumbled about the wait on the first tee. Halfway house was closed at 11am even though posted hours say 10am.",
  photo_observations: [
    {
      id: "P1",
      text: "Cart path on hole 7 near the footbridge: pothole roughly 2 ft across and a few inches deep, no cone or paint marking around it.",
      origin: "consultant_description",
    },
  ],
};
