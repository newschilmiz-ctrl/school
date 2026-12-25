/* =========================================================================
   YOU NEX 1-CLICK LIVE INTERACTIVE DEMO SANDBOX (demo-sandbox.js)
   Provides realistic Indian Coaching Institute sample data + in-memory
   Firebase RTDB mock so visitors can test Admin ERP, Student App (SSC CBT),
   and Teacher App live with zero signup and zero database pollution.
   ========================================================================= */
(function (global) {
  "use strict";

  function isoDate(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return d.toISOString().split("T")[0];
  }

  function isoDateTimeLocal(offsetMin = 0) {
    const d = new Date(Date.now() + offsetMin * 60000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function buildDemoStore() {
    const today = isoDate(0);
    const yest = isoDate(-1);
    const tenantId = "TEN-DEMO";

    const tenantMeta = {
      id: tenantId,
      name: "Apex Career Academy",
      owner: "Rajesh Kumar Verma",
      mobile: "9876543210",
      email: "director@apexcareer.demo",
      city: "Boring Road, Patna, Bihar",
      planName: "Pro Enterprise",
      planId: "plan_pro",
      status: "Active",
      expiry: isoDate(180),
      studentLimit: 1000,
      logoUrl: "/public/pwa-192x192.png",
      customDomain: "portal.apexcareer.in",
      customDomainStatus: "Pending DNS",
      featureOverrides: {
        core_admissions: true,
        manual_attendance: true,
        qr_attendance: true,
        fee_whatsapp: true,
        fee_defaulter_lock: true,
        notice_maker: true,
        id_card_studio: true,
        topper_certificates: true,
        omr_generator: true,
        online_mcq: true,
        enquiry_crm: true,
        expense_payroll: true,
        teacher_live: true,
        teacher_ai: true
      }
    };

    const tenantData = {
      settings: { ownerPin: "1234" },
      branches: {
        BR_KANK: { id: "BR_KANK", name: "Kankarbagh Branch", city: "Kankarbagh Main Rd, Patna", manager: "Ankit Sinha", mobile: "9835011223", createdAt: isoDate(-60) },
        BR_BAZ: { id: "BR_BAZ", name: "Bazar Samiti Branch", city: "Rajendra Nagar, Patna", manager: "Priya Kumari", mobile: "9835099887", createdAt: isoDate(-30) }
      },
      courses: {
        CRS1: { id: "CRS1", name: "SSC CGL & GD Target", fee: 8500, duration: "6 Months", subjects: "General Intelligence, General Awareness, Quantitative Aptitude, English", status: "Active" },
        CRS2: { id: "CRS2", name: "Class 12th Science (BSEB)", fee: 12000, duration: "12 Months", subjects: "Physics, Chemistry, Mathematics, Biology, Hindi, English", status: "Active" }
      },
      batches: {
        BAT1: { id: "BAT1", name: "SSC Morning 7AM", course: "SSC CGL & GD Target", timing: "07:00 AM - 10:00 AM", capacity: 80, branch: "Main Branch" },
        BAT2: { id: "BAT2", name: "12th Science Evening", course: "Class 12th Science (BSEB)", timing: "04:00 PM - 07:00 PM", capacity: 60, branch: "Kankarbagh Branch" },
        BAT3: { id: "BAT3", name: "SSC GD Foundation", course: "SSC CGL & GD Target", timing: "10:30 AM - 01:00 PM", capacity: 70, branch: "Bazar Samiti Branch" }
      },
      teachers: {
        TEA1: { id: "TEA1", name: "Dr. Vivek Mishra", mobile: "9876500001", email: "vivek@apex.demo", subjects: "Quantitative Aptitude, Mathematics", subjectsList: ["Quantitative Aptitude", "Mathematics"], assignedBatches: ["SSC Morning 7AM", "12th Science Evening"], monthlySalary: 28000, branch: "Main Branch", status: "Active", pin: "1234" },
        TEA2: { id: "TEA2", name: "Sunita Sharma", mobile: "9876500002", email: "sunita@apex.demo", subjects: "General Awareness, Physics", subjectsList: ["General Awareness", "Physics"], assignedBatches: ["SSC Morning 7AM", "SSC GD Foundation"], monthlySalary: 24000, branch: "Kankarbagh Branch", status: "Active", pin: "1234" },
        TEA3: { id: "TEA3", name: "Rohan Raj", mobile: "9876500003", email: "rohan@apex.demo", subjects: "General Intelligence, English", subjectsList: ["General Intelligence", "English"], assignedBatches: ["SSC Morning 7AM", "SSC GD Foundation"], monthlySalary: 22000, branch: "Bazar Samiti Branch", status: "Active", pin: "1234" }
      },
      students: {
        STU1: { id: "STU1", admNo: "101", name: "Aarav Kumar", father: "Manoj Kumar", mother: "Sunita Devi", dob: "2006-05-14", email: "aarav@apex.demo", address: "Boring Road, Patna", gender: "Male", mobile: "9876511111", parentMobile: "9876511110", course: "SSC CGL & GD Target", batch: "SSC Morning 7AM", selectedSubjects: ["General Intelligence", "General Awareness", "Quantitative Aptitude", "English"], subjects: "General Intelligence, General Awareness, Quantitative Aptitude, English", branch: "Main Branch", totalFee: 8500, discount: 500, paidFee: 8000, admDate: isoDate(-45), status: "Active", appAccess: "Enabled", pin: "1111" },
        STU2: { id: "STU2", admNo: "102", name: "Ananya Kumari", father: "Sanjay Prasad", gender: "Female", mobile: "9876522222", parentMobile: "9876522220", course: "SSC CGL & GD Target", batch: "SSC Morning 7AM", selectedSubjects: ["General Intelligence", "General Awareness", "English"], subjects: "General Intelligence, General Awareness, English", branch: "Main Branch", totalFee: 8500, discount: 0, paidFee: 6000, nextFeeDueDate: isoDate(5), admDate: isoDate(-40), status: "Active", appAccess: "Enabled", pin: "2222" },
        STU3: { id: "STU3", admNo: "103", name: "Rishabh Raj", father: "Dinesh Singh", gender: "Male", mobile: "9876533333", parentMobile: "9876533330", course: "Class 12th Science (BSEB)", batch: "12th Science Evening", selectedSubjects: ["Physics", "Chemistry", "Mathematics", "English"], subjects: "Physics, Chemistry, Mathematics, English", branch: "Kankarbagh Branch", totalFee: 12000, discount: 1000, paidFee: 9000, nextFeeDueDate: isoDate(-2), admDate: isoDate(-35), status: "Active", appAccess: "Enabled", pin: "3333" },
        STU4: { id: "STU4", admNo: "104", name: "Sneha Bharti", father: "Pramod Bharti", gender: "Female", mobile: "9876544444", parentMobile: "9876544440", course: "Class 12th Science (BSEB)", batch: "12th Science Evening", selectedSubjects: ["Physics", "Chemistry", "Biology", "Hindi", "English"], subjects: "Physics, Chemistry, Biology, Hindi, English", branch: "Kankarbagh Branch", totalFee: 12000, discount: 0, paidFee: 12000, admDate: isoDate(-30), status: "Active", appAccess: "Enabled", pin: "4444" },
        STU5: { id: "STU5", admNo: "105", name: "Vikash Yadav", father: "Ramesh Yadav", gender: "Male", mobile: "9876555555", parentMobile: "9876555550", course: "SSC CGL & GD Target", batch: "SSC GD Foundation", selectedSubjects: ["General Intelligence", "General Awareness", "Quantitative Aptitude", "English"], subjects: "General Intelligence, General Awareness, Quantitative Aptitude, English", branch: "Bazar Samiti Branch", totalFee: 8500, discount: 500, paidFee: 5000, nextFeeDueDate: isoDate(10), admDate: isoDate(-20), status: "Active", appAccess: "Enabled", pin: "5555" },
        STU6: { id: "STU6", admNo: "106", name: "Pooja Tiwari", father: "Alok Tiwari", gender: "Female", mobile: "9876566666", parentMobile: "9876566660", course: "SSC CGL & GD Target", batch: "SSC GD Foundation", selectedSubjects: ["General Awareness", "Quantitative Aptitude", "English"], subjects: "General Awareness, Quantitative Aptitude, English", branch: "Bazar Samiti Branch", totalFee: 8500, discount: 0, paidFee: 8500, admDate: isoDate(-15), status: "Active", appAccess: "Enabled", pin: "6666" }
      },
      onlineAdmissions: {
        "ADM-2026-1024": {
          refNo: "ADM-2026-1024",
          id: "ADM-2026-1024",
          name: "Priya Sharma",
          mobile: "9835099881",
          parentMobile: "9835099880",
          email: "priya.sharma@apex.demo",
          emailVerified: true,
          father: "Mahesh Sharma",
          mother: "Kavita Sharma",
          gender: "Female",
          dob: "2008-08-19",
          course: "Class 12th Science (BSEB)",
          preferredBatch: "12th Science Evening",
          selectedSubjects: ["Physics", "Chemistry", "Biology", "English"],
          subjects: "Physics, Chemistry, Biology, English",
          address: "Kankarbagh Colony, Patna",
          city: "Kankarbagh Colony, Patna",
          status: "Pending Approval",
          date: today,
          submittedAt: Date.now() - 7200000,
          ts: Date.now() - 7200000
        }
      },
      feePayments: {
        REC101: { id: "REC101", studentId: "STU1", studentName: "Aarav Kumar", admNo: "101", amount: 8000, mode: "UPI", date: isoDate(-40), note: "Full Course Fee", status: "Paid" },
        REC102: { id: "REC102", studentId: "STU2", studentName: "Ananya Kumari", admNo: "102", amount: 6000, mode: "Cash", date: isoDate(-25), note: "1st Installment", status: "Paid" },
        REC103: { id: "REC103", studentId: "STU3", studentName: "Rishabh Raj", admNo: "103", amount: 9000, mode: "Bank", date: isoDate(-20), note: "Installment 1 & 2", status: "Paid" },
        REC104: { id: "REC104", studentId: "STU4", studentName: "Sneha Bharti", admNo: "104", amount: 12000, mode: "UPI", date: isoDate(-18), note: "Full Annual Fee", status: "Paid" },
        REC105: { id: "REC105", studentId: "STU5", studentName: "Vikash Yadav", admNo: "105", amount: 5000, mode: "Cash", date: isoDate(-10), note: "Admission Fee", status: "Paid" },
        REC106: { id: "REC106", studentId: "STU6", studentName: "Pooja Tiwari", admNo: "106", amount: 8500, mode: "UPI", date: isoDate(-5), note: "Full Course Fee", status: "Paid" }
      },
      feeInstallments: {
        STU2: [
          { id: "EMI_2_1", label: "Installment 1", amount: 6000, paidAmount: 6000, dueDate: isoDate(-25), status: "Paid", paidDate: isoDate(-25), receiptId: "REC102" },
          { id: "EMI_2_2", label: "Installment 2", amount: 2500, paidAmount: 0, dueDate: isoDate(5), status: "Pending", paidDate: "", receiptId: "" }
        ],
        STU3: [
          { id: "EMI_3_1", label: "Installment 1", amount: 9000, paidAmount: 9000, dueDate: isoDate(-20), status: "Paid", paidDate: isoDate(-20), receiptId: "REC103" },
          { id: "EMI_3_2", label: "Installment 2", amount: 2000, paidAmount: 0, dueDate: isoDate(-2), status: "Pending", paidDate: "", receiptId: "" }
        ]
      },
      expenses: {
        EXP1: { id: "EXP1", title: "Classroom Rent (Main Branch)", category: "Rent", amount: 14000, date: isoDate(-12), branch: "Main Branch" },
        EXP2: { id: "EXP2", title: "OMR Printing & Stationery", category: "Printing", amount: 3200, date: isoDate(-8), branch: "Kankarbagh Branch" },
        EXP3: { id: "EXP3", title: "Electricity & Broadband", category: "Utilities", amount: 2600, date: isoDate(-4), branch: "Bazar Samiti Branch" }
      },
      salaryPayments: {
        SAL1: { id: "SAL1", teacherId: "TEA1", teacherName: "Dr. Vivek Mishra", amount: 14000, month: today.slice(0, 7), date: isoDate(-6), mode: "Bank" }
      },
      attendance: {
        [today]: {
          "SSC Morning 7AM": { STU1: "Present", STU2: "Present" },
          "12th Science Evening": { STU3: "Present", STU4: "Late" },
          "SSC GD Foundation": { STU5: "Present", STU6: "Absent" }
        },
        [yest]: {
          "SSC Morning 7AM": { STU1: "Present", STU2: "Absent" },
          "12th Science Evening": { STU3: "Present", STU4: "Present" },
          "SSC GD Foundation": { STU5: "Present", STU6: "Present" }
        }
      },
      timetable: {
        TT1: { id: "TT1", date: "Daily Mon-Sat", start: "07:00 AM", end: "08:30 AM", batch: "SSC Morning 7AM", subject: "Quantitative Aptitude", teacher: "Dr. Vivek Mishra", room: "Hall A", status: "Scheduled" },
        TT2: { id: "TT2", date: "Daily Mon-Sat", start: "08:30 AM", end: "10:00 AM", batch: "SSC Morning 7AM", subject: "General Awareness", teacher: "Sunita Sharma", room: "Hall A", status: "Scheduled" },
        TT3: { id: "TT3", date: "Daily Mon-Sat", start: "04:00 PM", end: "05:30 PM", batch: "12th Science Evening", subject: "Physics", teacher: "Sunita Sharma", room: "Room 201", status: "Scheduled" }
      },
      notifications: {
        NOT1: { id: "NOT1", ref: "NOT-2026-001", date: today, time: "09:30 AM", batch: "All Batches", title: "All-India SSC Mock Test Schedule", msg: "Iss Sunday subah 7:00 baje SSC CGL & GD CBT Mock Test hoga. Sabhi students 15 minute pehle login karein.", postedBy: "Rajesh Kumar Verma", ts: Date.now() - 3600000 }
      },
      materials: {
        MAT1: { id: "MAT1", title: "SSC Reasoning — Coding & Analogy Notes", subject: "General Intelligence", chapter: "Chapter 1", batch: "SSC Morning 7AM", type: "PDF", url: "https://sarkarisetu.site/", date: today, published: true },
        MAT2: { id: "MAT2", title: "Indian Constitution One-Shot Revision", subject: "General Awareness", chapter: "Polity", batch: "All Batches", type: "PDF", url: "https://sarkarisetu.site/", date: yest, published: true }
      },
      homework: {
        HW1: { id: "HW1", title: "Solve 25 Percentage PYQ Problems", subject: "Quantitative Aptitude", batch: "SSC Morning 7AM", due: isoDate(2), maxMarks: 25, desc: "Submit notebook in morning class or upload clear photo.", latePolicy: "Allowed" }
      },
      enquiries: {
        ENQ1: { id: "ENQ1", name: "Kunal Kashyap", mobile: "9123456789", course: "SSC CGL & GD Target", source: "Institute Website", status: "Follow-up", assignedTo: "Ankit Sinha", followUpDate: today, note: "Interested in 7AM batch", date: isoDate(-2), followUpHistory: [{ date: isoDate(-1), outcome: "Demo Class Scheduled", note: "Will visit tomorrow morning", by: "Ankit Sinha" }] },
        ENQ2: { id: "ENQ2", name: "Simran Gupta", mobile: "9123456700", course: "Class 12th Science (BSEB)", source: "Walk-in", status: "Converted", assignedTo: "Ankit Sinha", followUpDate: isoDate(-5), note: "Admitted to 12th Science Evening", date: isoDate(-7) }
      },
      questionBank: {
        QB_DEMO_1: { id: "QB_DEMO_1", subject: "General Awareness", chapter: "Indian Polity", type: "mcq", difficulty: "Easy", marks: 2, q: "Which Article guarantees Right to Equality?", A: "Article 12", B: "Article 14", C: "Article 19", D: "Article 21", ans: "B", exp: "Article 14 ensures equality before law." },
        QB_DEMO_2: { id: "QB_DEMO_2", subject: "Physics", chapter: "Electrostatics", type: "mcq", difficulty: "Medium", marks: 1, q: "SI unit of electric charge is:", A: "Volt", B: "Ampere", C: "Coulomb", D: "Ohm", ans: "C", exp: "Electric charge is measured in Coulombs (C)." },
        QB_DEMO_3: { id: "QB_DEMO_3", subject: "Physics", chapter: "Electrostatics", type: "subjective", category: "short", difficulty: "Medium", marks: 2, q: "State Coulomb's law of electrostatics." }
      },
      fullExams: {
        EX_DEMO_1: {
          id: "EX_DEMO_1",
          name: "BSEB 12th Physics Unit Test 01",
          title: "BSEB 12th Physics Unit Test 01",
          batch: "12th Science Evening",
          subject: "Physics",
          date: today,
          examTime: "04:00 PM — 05:30 PM",
          examCenter: "Main Coaching Campus",
          roomsConfig: "Hall 1, Hall 2",
          seatsPerRoom: 30,
          qCount: 50,
          totalQuestions: 2,
          marksPerQ: 1,
          totalMarks: 50,
          resultPublished: false,
          masterQuestions: [
            { id: "Q_D1", q: "SI unit of electric charge is:", A: "Volt", B: "Ampere", C: "Coulomb", D: "Ohm", ans: "C", marks: 1 },
            { id: "Q_D2", q: "SI unit of electric potential is:", A: "Joule", B: "Volt", C: "Watt", D: "Tesla", ans: "B", marks: 1 }
          ],
          answerKeys: { A: { 1: "C", 2: "B" } },
          seatingPlan: {
            STU3: { room: "Hall 1", seatNo: 1 },
            STU4: { room: "Hall 1", seatNo: 2 }
          },
          examAttendance: { STU3: "Present", STU4: "Present" },
          results: {
            STU3: { marks: 2, correct: 2, wrong: 0, set: "A" }
          }
        }
      },
      staff: {
        STF1: { id: "STF1", name: "Ankit Sinha", role: "Branch Manager", mobile: "9835011223", email: "ankit@apex.demo", pin: "1234", branch: "Kankarbagh Branch", status: "Active" },
        STF2: { id: "STF2", name: "Meera Devi", role: "Accountant", mobile: "9835077665", email: "meera@apex.demo", pin: "1234", branch: "Main Branch", status: "Active" }
      },
      mcqTests: {
        CBT_LIVE: {
          id: "CBT_LIVE",
          title: "SSC CGL Tier-1 Live Demo CBT",
          batch: "SSC Morning 7AM",
          subject: "Full Mock (4 Sections)",
          examPattern: "ssc",
          durationMin: 20,
          marksPerQ: 2,
          negMarks: 0.5,
          startAt: isoDateTimeLocal(-15),
          endAt: isoDateTimeLocal(180),
          published: true,
          resultPublished: false,
          securityMode: "standard",
          createdAt: today,
          questions: [
            { section: "General Intelligence", q: "If BOOK is coded as 43, what is the code for PEN?", A: "35", B: "32", C: "38", D: "40", ans: "A", marks: 2, exp: "P(16)+E(5)+N(14) = 35." },
            { section: "General Awareness", q: "Which Article of the Indian Constitution deals with Right to Equality?", A: "Article 12", B: "Article 14", C: "Article 19", D: "Article 21", ans: "B", marks: 2, exp: "Article 14 guarantees Equality before law." },
            { section: "Quantitative Aptitude", q: "A train running at 72 km/h crosses a pole in 15 seconds. What is the length of the train?", A: "250 m", B: "280 m", C: "300 m", D: "320 m", ans: "C", marks: 2, exp: "Speed = 72 × 5/18 = 20 m/s; Length = 20 × 15 = 300 m." },
            { section: "English Comprehension", q: "Select the synonym of the word 'Benevolent'.", A: "Cruel", B: "Kind", C: "Hostile", D: "Indifferent", ans: "B", marks: 2, exp: "Benevolent means well-meaning and kindly." }
          ]
        },
        CBT_UPCOMING: {
          id: "CBT_UPCOMING",
          title: "SSC GD Speed Drill (Starts Soon)",
          batch: "SSC Morning 7AM",
          subject: "General Awareness & Maths",
          examPattern: "ssc",
          durationMin: 15,
          marksPerQ: 2,
          negMarks: 0.25,
          startAt: isoDateTimeLocal(2),
          endAt: isoDateTimeLocal(60),
          published: true,
          resultPublished: false,
          securityMode: "standard",
          createdAt: today,
          questions: [
            { section: "General Awareness", q: "Capital of Bihar is:", A: "Gaya", B: "Patna", C: "Bhagalpur", D: "Muzaffarpur", ans: "B", marks: 2, exp: "Patna is the capital of Bihar." },
            { section: "Quantitative Aptitude", q: "What is 15% of 400?", A: "50", B: "55", C: "60", D: "65", ans: "C", marks: 2, exp: "0.15 × 400 = 60." }
          ]
        },
        CBT_DONE: {
          id: "CBT_DONE",
          title: "SSC Weekly Mock #04 (Published Result)",
          batch: "SSC Morning 7AM",
          subject: "All Subjects",
          examPattern: "ssc",
          durationMin: 15,
          marksPerQ: 2,
          negMarks: 0.5,
          startAt: isoDateTimeLocal(-1440),
          endAt: isoDateTimeLocal(-1200),
          published: true,
          resultPublished: true,
          securityMode: "standard",
          createdAt: yest,
          questions: [
            { section: "General Awareness", q: "Who is known as the Father of the Indian Constitution?", A: "Mahatma Gandhi", B: "Dr. B. R. Ambedkar", C: "Jawaharlal Nehru", D: "Sardar Patel", ans: "B", marks: 2 },
            { section: "Quantitative Aptitude", q: "Simple interest on ₹2000 at 10% for 2 years is:", A: "₹200", B: "₹300", C: "₹400", D: "₹500", ans: "C", marks: 2 }
          ]
        }
      },
      examAttempts: {
        CBT_DONE: {
          STU1: { studentId: "STU1", studentName: "Aarav Kumar", admNo: "101", score: 4, totalMarks: 4, maxMarks: 4, correct: 2, wrong: 0, skipped: 0, pct: 100, submittedAt: yest, answers: { 0: "B", 1: "C" } },
          STU2: { studentId: "STU2", studentName: "Ananya Kumari", admNo: "102", score: 1.5, totalMarks: 4, maxMarks: 4, correct: 1, wrong: 1, skipped: 0, pct: 38, submittedAt: yest, answers: { 0: "B", 1: "B" } }
        }
      },
      mcqAttempts: {
        CBT_DONE: {
          STU1: { studentId: "STU1", studentName: "Aarav Kumar", admNo: "101", score: 4, maxMarks: 4, correct: 2, wrong: 0, skipped: 0, pct: 100, submittedAt: yest, answers: { 0: "B", 1: "C" } },
          STU2: { studentId: "STU2", studentName: "Ananya Kumari", admNo: "102", score: 1.5, maxMarks: 4, correct: 1, wrong: 1, skipped: 0, pct: 38, submittedAt: yest, answers: { 0: "B", 1: "B" } }
        }
      },
      logs: {
        LOG1: { id: "LOG1", time: `${today} 09:15 AM`, ts: Date.now() - 5400000, actor: "Rajesh Kumar Verma", role: "Owner Admin", action: "FEE_COLLECTED", details: "₹8,500 from Pooja Tiwari [REC106]" },
        LOG2: { id: "LOG2", time: `${today} 09:40 AM`, ts: Date.now() - 3200000, actor: "Ankit Sinha", role: "Branch Manager", action: "ATTENDANCE_SAVED", details: "Marked 12th Science Evening attendance (Kankarbagh Branch)" },
        LOG3: { id: "LOG3", time: `${today} 10:05 AM`, ts: Date.now() - 1800000, actor: "Rajesh Kumar Verma", role: "Owner Admin", action: "EXAM_PUBLISHED", details: "Published SSC CGL Tier-1 Live Demo CBT" },
        LOG4: { id: "LOG4", time: `${yest} 06:20 PM`, ts: Date.now() - 60000000, actor: "Meera Devi", role: "Accountant", action: "EXPENSE_ADDED", details: "₹2,600 Electricity & Broadband (Bazar Samiti Branch)" }
      }
    };

    return {
      edusaas_v1: {
        plans: {
          plan_pro: {
            id: "plan_pro",
            name: "Pro Enterprise",
            studentLimit: 1000,
            features: tenantMeta.featureOverrides
          }
        },
        coachings: { [tenantId]: tenantMeta },
        tickets: {}
      },
      edusaas_tenants: {
        [tenantId]: tenantData
      }
    };
  }

  function createMockDB() {
    const store = buildDemoStore();
    const listeners = [];

    function getByPath(path) {
      const parts = String(path || "").split("/").filter(Boolean);
      let cur = store;
      for (const p of parts) {
        if (cur == null || typeof cur !== "object") return null;
        cur = cur[p];
      }
      return cur === undefined ? null : deepClone(cur);
    }

    function setByPath(path, val) {
      const parts = String(path || "").split("/").filter(Boolean);
      if (!parts.length) return;
      let cur = store;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      const last = parts[parts.length - 1];
      if (val === null || val === undefined) delete cur[last];
      else cur[last] = deepClone(val);
      notify(path);
    }

    function updateByPath(path, patch) {
      const cur = getByPath(path) || {};
      const next = Object.assign({}, cur, deepClone(patch || {}));
      setByPath(path, next);
    }

    function notify(changedPath) {
      listeners.forEach((l) => {
        if (
          changedPath === l.path ||
          changedPath.startsWith(l.path + "/") ||
          l.path.startsWith(changedPath + "/")
        ) {
          const val = getByPath(l.path);
          try { l.cb({ val: () => val, exists: () => val !== null && val !== undefined }); } catch (_) {}
        }
      });
    }

    return {
      ref(path) {
        const clean = String(path || "").replace(/^\/+|\/+$/g, "");
        return {
          once(evt) {
            const val = getByPath(clean);
            return Promise.resolve({ val: () => val, exists: () => val !== null && val !== undefined });
          },
          on(evt, cb) {
            listeners.push({ path: clean, cb });
            const val = getByPath(clean);
            setTimeout(() => {
              try { cb({ val: () => val, exists: () => val !== null && val !== undefined }); } catch (_) {}
            }, 20);
          },
          off() {},
          set(val) {
            setByPath(clean, val);
            return Promise.resolve();
          },
          update(patch) {
            updateByPath(clean, patch);
            return Promise.resolve();
          },
          remove() {
            setByPath(clean, null);
            return Promise.resolve();
          },
          push(val) {
            const key = "DEMO_" + Date.now() + "_" + Math.floor(Math.random() * 999);
            const childPath = `${clean}/${key}`;
            if (val !== undefined) setByPath(childPath, val);
            return Promise.resolve({ key });
          }
        };
      }
    };
  }

  function isDemoRequested() {
    const p = new URLSearchParams(global.location.search || "");
    return p.get("demo") === "1" || p.get("demo") === "true";
  }

  function mountDemoBanner(roleLabel) {
    if (document.getElementById("ynDemoBanner")) return;
    const bar = document.createElement("div");
    bar.id = "ynDemoBanner";
    bar.style.cssText = [
      "position:fixed", "bottom:12px", "right:12px", "z-index:940",
      "background:#18181b", "color:#f6f5f1", "border:1px solid #3f3f46",
      "border-radius:6px", "padding:7px 10px", "display:flex", "align-items:center",
      "gap:10px", "font-size:12px", "font-weight:500", "box-shadow:0 8px 20px rgba(24,24,27,0.22)",
      "font-family:'IBM Plex Sans',system-ui,sans-serif"
    ].join(";");
    bar.innerHTML = `
      <span>Interactive Demo (${roleLabel}) · Sample data only</span>
      <a href="/" style="background:#0f5c52;color:#fff;padding:4px 10px;border-radius:4px;text-decoration:none;font-size:11.5px;font-weight:600;white-space:nowrap;">Exit Demo</a>
    `;
    document.body.appendChild(bar);
  }

  global.YouNexDemo = {
    TENANT_ID: "TEN-DEMO",
    isDemoRequested,
    createMockDB,
    mountDemoBanner,
    adminSession: {
      tenantId: "TEN-DEMO",
      role: "Owner Admin",
      name: "Rajesh Kumar Verma",
      mobile: "9876543210",
      isDemo: true
    },
    studentSession: {
      tenantId: "TEN-DEMO",
      studentId: "STU1",
      admNo: "101",
      name: "Aarav Kumar",
      isDemo: true
    },
    teacherSession: {
      tenantId: "TEN-DEMO",
      teacherId: "TEA1",
      name: "Dr. Vivek Mishra",
      mobile: "9876500001",
      isDemo: true
    }
  };
})(window);
