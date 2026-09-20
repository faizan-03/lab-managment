// The student portal's own dashboard screen, rendered inside the ClassAdmin shell
// so the sidebar stays put. The frame above it says which of a class admin's
// two modes this is: their own record, not a duty they perform for the class.
import StudentDashboardPage from "@/app/(student)/student/dashboard/page";
import { StudentViewFrame } from "@/components/classadmin/StudentViewFrame";

export default function ClassAdminStudentDashboardPage() {
  return (
    <StudentViewFrame>
      <StudentDashboardPage />
    </StudentViewFrame>
  );
}
