export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type Role = "applicant" | "student" | "registrar" | "admin";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: Role;
  student_number: string | null;
  is_registrar: boolean;
}

export interface Campus {
  id: number;
  slug: string;
  name: string;
  code: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  description: string;
  image_url: string;
  is_main: boolean;
}

export interface Program {
  id: number;
  slug: string;
  code: string;
  name: string;
  level: "undergraduate" | "graduate" | "eteeap";
  duration_years: number;
  description: string;
  is_open_for_enrollment: boolean;
  college: number;
  college_acronym: string;
  college_name: string;
}

export interface College {
  id: number;
  slug: string;
  name: string;
  acronym: string;
  description: string;
  dean: string;
  email: string;
  accent_color: string;
  campus: number | null;
  program_count: number;
  programs?: Program[];
}

export type PostCategory = "news" | "announcement" | "advisory" | "president";

export interface Post {
  id: number;
  slug: string;
  title: string;
  category: PostCategory;
  category_label: string;
  excerpt: string;
  cover: string | null;
  campus_name: string | null;
  tags: string;
  is_featured: boolean;
  is_pinned: boolean;
  published_at: string;
  body?: string;
  author_name?: string;
}

export interface EventItem {
  id: number;
  slug: string;
  title: string;
  kind: "academic" | "event" | "deadline" | "holiday";
  kind_label: string;
  description: string;
  starts_on: string;
  ends_on: string | null;
  location: string;
  campus_name: string | null;
}

export interface Faq {
  id: number;
  question: string;
  answer: string;
  category: string;
  category_label: string;
}

export interface Office {
  id: number;
  slug: string;
  name: string;
  group: string;
  group_label: string;
  description: string;
  email: string;
  phone: string;
  location: string;
  handles_concerns: boolean;
}

export interface Opportunity {
  id: number;
  kind: "bid" | "career";
  title: string;
  mode: string;
  description: string;
  posted_on: string;
  deadline: string | null;
  document_url: string;
}

export interface Stats {
  enrolled_students: number;
  full_time_faculty: number;
  colleges: number;
  programs: number;
  campuses: number;
}

export interface Term {
  id: number;
  label: string;
  school_year: string;
  semester: string;
  enrollment_opens: string;
  enrollment_closes: string;
  classes_start: string | null;
  is_active: boolean;
  is_enrollment_open: boolean;
  max_units: string;
  tuition_per_unit: string;
  free_tuition_undergrad: boolean;
}

export interface Section {
  id: number;
  code: string;
  subject_code: string;
  subject_title: string;
  units: string;
  year_level: number;
  schedule: string;
  room: string;
  instructor: string;
  capacity: number;
  seats_taken: number;
  seats_left: number;
}

export type AppStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "for_revision"
  | "for_payment"
  | "enrolled"
  | "rejected"
  | "cancelled";

export interface EnrollmentDocument {
  id: number;
  doc_type: string;
  doc_type_label: string;
  url: string;
  original_name: string;
  review_status: "pending" | "verified" | "rejected";
  review_note: string;
  uploaded_at: string;
}

export interface Assessment {
  total_units: string;
  tuition: string;
  fees: { name: string; amount: string; covered: boolean }[];
  subsidy: string;
  total_due: string;
  free_tuition_applied: boolean;
}

export interface Application {
  id: number;
  reference_no: string;
  status: AppStatus;
  status_label: string;
  is_editable: boolean;
  remarks: string;
  term: number;
  term_label: string;
  program: number;
  program_name: string;
  program_code: string;
  campus: number;
  campus_name: string;
  student_type: string;
  student_type_label: string;
  year_level: number;
  middle_name: string;
  birth_date: string | null;
  sex: string;
  address: string;
  contact_number: string;
  guardian_name: string;
  guardian_contact: string;
  last_school_attended: string;
  lrn: string;
  student: User;
  selected_sections: Section[];
  documents: EnrollmentDocument[];
  required_documents: { doc_type: string; label: string }[];
  missing_requirements: string[];
  assessment: Assessment;
  logs: { from_status: string; to_status: string; actor_name: string | null; note: string; created_at: string }[];
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationListItem {
  id: number;
  reference_no: string;
  status: AppStatus;
  status_label: string;
  term_label: string;
  program_code: string;
  campus_name: string;
  student_type: string;
  year_level: number;
  student_name: string;
  student_email: string;
  submitted_at: string | null;
  updated_at: string;
}

export interface ChatSource {
  kind: string;
  title: string;
  url: string;
}

export interface ChatReply {
  session_id: string;
  message_id: number;
  reply: string;
  sources: ChatSource[];
  provider: string;
}
