// The student portal's own task report screen, rendered inside the ClassAdmin shell
// so the sidebar stays put. The frame above it says which of a class admin's
// two modes this is: their own record, not a duty they perform for the class.
import StudentTaskReportPage from "@/app/(student)/student/task-report/page";
import { StudentViewFrame } from "@/components/classadmin/StudentViewFrame";

export default function ClassAdminStudentTaskReportPage() {
  return (
    <StudentViewFrame>
      <StudentTaskReportPage />
    </StudentViewFrame>
  );
}
