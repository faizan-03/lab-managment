// The student portal's own profile screen, rendered inside the ClassAdmin shell
// so the sidebar stays put. The frame above it says which of a class admin's
// two modes this is: their own record, not a duty they perform for the class.
import StudentProfilePage from "@/app/(student)/student/profile/page";
import { StudentViewFrame } from "@/components/classadmin/StudentViewFrame";

export default function ClassAdminStudentProfilePage() {
  return (
    <StudentViewFrame>
      <StudentProfilePage />
    </StudentViewFrame>
  );
}
