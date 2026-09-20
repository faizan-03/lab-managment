// The student portal's own attendance screen, rendered inside the ClassAdmin shell
// so the sidebar stays put. The frame above it says which of a class admin's
// two modes this is: their own record, not a duty they perform for the class.
import StudentAttendancePage from "@/app/(student)/student/attendance/page";
import { StudentViewFrame } from "@/components/classadmin/StudentViewFrame";

export default function ClassAdminStudentAttendancePage() {
  return (
    <StudentViewFrame>
      <StudentAttendancePage />
    </StudentViewFrame>
  );
}
