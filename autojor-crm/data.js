/* Static content for the Autojor Onboarding CRM demo (fictional company). */
const DOMAIN = "Autojoritcompany.com";

const DIRECTORY = [
  { role: "Supervisor", name: "Alex Miller", email: "alex.miller@Autojoritcompany.com", phone: "555-123-0058", for: "Schedules, priorities, day-to-day questions" },
  { role: "IT Manager", name: "Jack Martin", email: "jack.martin@Autojoritcompany.com", phone: "555-123-4567", for: "Systems, security and access escalations" },
  { role: "HR Representative", name: "Nora Patel", email: "nora.patel@Autojoritcompany.com", phone: "555-246-3829", for: "Benefits, payroll, policies, leave" },
  { role: "IT Help Desk", name: "IT Help Desk", email: "helpdesk@Autojoritcompany.com", phone: "555-987-6543", for: "Accounts, devices, VPN, software. Mon–Fri, 8:00 AM–5:00 PM" },
];

/* Every module has 4 checklist items so progress is easy to compare. */
const MODS = [
  {
    title: "Welcome, Company Values & Key Directory", short: "Welcome & Directory", dur: "4:30",
    video: "Welcome to Autojor IT Company",
    intro: "Meet the team, learn what we stand for, and save the one directory you need for every question.",
    sections: [
      { h: "Company values", items: ["Customer first: we solve the problem behind the ticket.", "Own it: raise issues early and follow through.", "Secure by default: protect data, systems and people.", "Keep learning: share what you know, ask for what you don't."] },
    ],
    directory: true,
    note: "One directory replaces the old per-department contact sheets. If a contact changes, this is the only place we update.",
    checks: ["I saved the Key Directory contacts to my phone and email", "I know to contact HR for benefits/payroll and the Help Desk for IT issues", "I reviewed the four company values", "I know the Help Desk hours: Monday–Friday, 8:00 AM–5:00 PM"],
    ack: "I acknowledge that I reviewed the company values and know how to reach my Supervisor, IT Manager, HR and the Help Desk.",
  },
  {
    title: "Passwordless Account Setup & Network Access", short: "Account & Network Setup", dur: "6:15",
    video: "Passkeys, 2FA, VPN and shared drives",
    intro: "Activate your company email, bind a passkey and 2FA device, and learn how network and software access is granted.",
    sections: [
      { h: "Company email activation", items: ["Your address follows first.last@Autojoritcompany.com.", "Activate it from the invitation sent by the Help Desk."] },
      { h: "Passwordless sign-in", items: ["Bind a passkey (device biometrics or security key) to your account.", "Register a 2FA device for one-time verification codes.", "Static passwords are retired: you will never create or reset one."] },
      { h: "Network access", items: ["Drive X: project files for your assigned work.", "Drive Y: department resources and shared references.", "Both drives unlock when onboarding is complete (see Training Mode)."] },
      { h: "VPN & role-specific software", items: ["Install the company VPN client and connect once to confirm it works.", "Your Supervisor confirms the role-specific software list for your position."] },
    ],
    replaces: "Replaces the legacy static-password setup guide.",
    checks: ["I activated my company email", "I bound a passkey and registered my 2FA device", "I installed the VPN client and connected successfully", "I understand how Drive X / Drive Y and role-specific software are granted"],
    ack: "I acknowledge that company accounts are passwordless and I will not share or write down passkeys or 2FA codes.",
  },
  {
    title: "IT Security & Automated Cloud Backup", short: "Security & Backup", dur: "7:05",
    video: "Security essentials and automated backup",
    intro: "How we protect company data: automatic backup, encryption, least-privilege access, and approved software.",
    sections: [
      { h: "Automated endpoint backup", items: ["A backup agent is pre-installed on every company workstation.", "Files back up to the cloud automatically: no manual copies, USB drives or personal cloud storage."] },
      { h: "Data encryption", items: ["Workstation disks are encrypted.", "Data is encrypted in transit over VPN and company services."] },
      { h: "Role-based access control", items: ["You get the access your role needs, nothing more.", "Request changes through the Help Desk with your Supervisor's approval."] },
      { h: "Approved office productivity software", items: ["Use only the company-approved office suite and tools.", "Need something else? Submit a request to the Help Desk."] },
    ],
    replaces: "Replaces the outdated policy that required employees to back up their own files manually.",
    checks: ["I confirmed the backup agent is running on my workstation", "I understand backups are automatic and I never copy company files to USB or personal storage", "I understand role-based access and how to request changes", "I know where to find the approved software list"],
    ack: "I acknowledge the IT Security and Automated Backup policies and will report suspected incidents to the Help Desk immediately.",
  },
  {
    title: "Workplace Conduct, Attendance & Timekeeping", short: "Conduct & Timekeeping", dur: "5:40",
    video: "How we work together",
    intro: "Our expectations for professional behavior, appearance and communication, and how to record your time.",
    sections: [
      { h: "Code of Conduct", items: ["Treat everyone with respect; harassment and discrimination are never tolerated.", "Report concerns to your Supervisor or HR."] },
      { h: "Dress code", items: ["Business casual in the office; client-ready for meetings.", "Ask your Supervisor about role-specific safety or equipment needs."] },
      { h: "Communication standards", items: ["Respond to messages within your team's agreed window.", "Use company email and chat for work; keep client data out of personal channels."] },
      { h: "Electronic timekeeping", items: ["Log your time in the electronic timekeeping system every day.", "Fix mistakes the same day and let your Supervisor know about absences early."] },
    ],
    checks: ["I read the Code of Conduct", "I understand the dress code and communication standards", "I signed in to the electronic timekeeping system", "I know to log my time daily and report absences early"],
    ack: "I acknowledge the Code of Conduct, attendance expectations and the requirement to log my time daily.",
  },
  {
    title: "Employee Benefits Enrollment", short: "Benefits Enrollment", dur: "6:50",
    video: "Your benefits, explained",
    intro: "Choose your coverage and understand time off and retirement. Questions go to Nora Patel in HR.",
    sections: [
      { h: "Health coverage", items: ["Medical, dental and vision plans: choose one of each, or waive."] },
      { h: "Retirement", items: ["401(k) with employer matching on your contributions: enroll to receive the match."] },
      { h: "Time off", items: ["PTO accrues each pay period based on your tenure.", "Paid company holidays are posted on the HR calendar."] },
      { h: "Protection & wellbeing", items: ["Life and disability insurance.", "Employee Assistance Program (EAP) for confidential support."] },
    ],
    checks: ["I reviewed the medical, dental and vision options", "I reviewed the 401(k) employer match and enrollment steps", "I understand PTO accrual and the paid holiday calendar", "I reviewed the life, disability and EAP benefits"],
    ack: "I acknowledge that I reviewed my benefits and will complete enrollment with HR within my enrollment window.",
  },
  {
    title: "Ongoing Training, Workshops & Mentorship", short: "Training & Mentorship", dur: "5:10",
    video: "Grow your career at Autojor",
    intro: "Onboarding is just the start. Here is how you keep learning and who will help you along the way.",
    sections: [
      { h: "On-the-job training", items: ["Structured tasks and shadowing agreed with your Supervisor."] },
      { h: "Professional development workshops", items: ["Regular workshops on technical and workplace skills."] },
      { h: "Industry certifications", items: ["Role-aligned certification paths; talk to your Supervisor about goals."] },
      { h: "Peer mentorship", items: ["You are paired with an experienced teammate for your first months."] },
    ],
    checks: ["I discussed on-the-job training goals with my Supervisor", "I browsed the workshop schedule", "I identified a certification path to explore", "I met (or scheduled time with) my peer mentor"],
    ack: "I acknowledge my ongoing training plan and commit to meeting with my mentor and Supervisor regularly.",
  },
];

/* Notification triggers. `ch` = default channels. aud = who the email/push goes to. */
const TRIGGERS = [
  { key: "welcome", label: "Hire whitelisted", desc: "Welcome email with login instructions when a supervisor whitelists a new hire.", aud: "hire", ch: { email: true, push: false, slack: true } },
  { key: "module_complete", label: "Module completed", desc: "Progress push to the hire and a CRM progress payload to Slack after each module.", aud: "hire", ch: { email: false, push: true, slack: true } },
  { key: "stall", label: "No progress for 48 hours", desc: "Reminder to the hire and an alert to the supervisor in Slack.", aud: "hire", ch: { email: true, push: true, slack: true } },
  { key: "all_done", label: "All 6 modules complete", desc: "Notify the supervisor and release full system access.", aud: "sup", ch: { email: true, push: true, slack: true } },
  { key: "access", label: "Access mode changed", desc: "Tell the hire when Training-Only Mode or Full System Access is toggled.", aud: "hire", ch: { email: true, push: true, slack: false } },
];
