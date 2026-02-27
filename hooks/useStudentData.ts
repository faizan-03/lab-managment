import { useApi } from "./useApi";

export type Task = {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  guidelines: string | null;
  created_at: string;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
  score: number | null;
  feedback: string | null;
};

export type AttendanceRecord = {
  id: string;
  status: "PRESENT" | "ABSENT" | "LATE";
  lab_session: {
    session_date: string;
    session_number: number;
    is_locked: boolean;
  };
};

export type GradeData = {
  taskPct: number;
  attendancePct: number;
  overallPct: number;
  letter: string;
  scoredTasks: number;
  totalTasks: number;
  totalSessions: number;
};

export type GradeResponse = {
  visible: boolean;
  showPercentage: boolean;
  showLetterGrade: boolean;
  grade: GradeData | null;
};

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  roll_number: string | null;
  whatsapp_number: string | null;
  is_verified: boolean;
  avatarUrl: string | null;
};

// Custom hooks for each data type
export function useTasks() {
  return useApi<{ tasks: Task[] }>(
    async () => {
      const res = await fetch("/api/student/tasks");
      if (!res.ok) throw new Error("Failed to load tasks");
      return res.json();
    },
    { cacheKey: "student-tasks", cacheDuration: 2 * 60 * 1000 },
  );
}

export function useAttendance() {
  return useApi<{ records: AttendanceRecord[] }>(
    async () => {
      const res = await fetch("/api/student/attendance");
      if (!res.ok) throw new Error("Failed to load attendance");
      return res.json();
    },
    { cacheKey: "student-attendance", cacheDuration: 5 * 60 * 1000 },
  );
}

export function useGrade() {
  return useApi<GradeResponse>(
    async () => {
      const res = await fetch("/api/student/grade");
      if (!res.ok) throw new Error("Failed to load grade");
      return res.json();
    },
    { cacheKey: "student-grade", cacheDuration: 5 * 60 * 1000 },
  );
}

export function useProfile() {
  return useApi<{ user: UserProfile }>(
    async () => {
      const res = await fetch("/api/student/profile");
      if (!res.ok) throw new Error("Failed to load profile");
      return res.json();
    },
    { cacheKey: "student-profile", cacheDuration: 10 * 60 * 1000 },
  );
}
