  async login() {
    const tid = document.getElementById("tLoginTenant").value.trim().toUpperCase();
    const ident = document.getElementById("tLoginIdentity").value.trim().toLowerCase();
    const err = document.getElementById("authError");
    if (!tid || !ident) {
      err.textContent = "Tenant ID और Mobile/Email दोनों दर्ज करें।";
      err.style.display = "block";
      return;
    }

    try {
      const teaSnap = await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers`).once("value");
      const teachers = teaSnap.val() || {};
      let found = Object.values(teachers).find(t =>
        (t.mobile || "").toLowerCase().includes(ident) || (t.email || "").toLowerCase() === ident
      );

      // Coaching Owner को भी सीधे Faculty Login की अनुमति दें
      if (!found) {
        const coachSnap = await this.db.ref(`${this.SAAS_ROOT}/coachings/${tid}`).once("value");
        const c = coachSnap.val();
        if (c && ((c.mobile || "").toLowerCase().includes(ident) || (c.email || "").toLowerCase() === ident)) {
          found = {
            id: "TEA_OWNER",
            name: c.owner || "Director",
            mobile: c.mobile,
            email: c.email || "",
            subjectsList: ["All Subjects"],
            assignedBatches: [],
            status: "Active"
          };
          await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/TEA_OWNER`).set(found);
        }
      }

      if (!found) {
        err.textContent = `Tenant "${tid}" में यह Mobile/Email रजिस्टर्ड नहीं है।`;
        err.style.display = "block";
        return;
      }
      if (found.status === "Inactive") {
        err.textContent = "आपका Teacher Account Inactive है।";
        err.style.display = "block";
        return;
      }
      this.session = { tenantId: tid, teacherId: found.id };
      sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(this.session));
      this.boot();
    } catch (e) {
      err.textContent = "Firebase Error: " + e.message;
      err.style.display = "block";
    }
  },
