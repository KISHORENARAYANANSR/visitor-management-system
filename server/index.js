const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const nodemailer = require("nodemailer");
const { v4: uuidv4 } = require("uuid");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = 5000;
const DATA_FILE = path.join(__dirname, "visitors.json");

// --- Load existing data from visitors.json ---
let visitors = [];
if (fs.existsSync(DATA_FILE)) {
  try {
    const data = fs.readFileSync(DATA_FILE, "utf8");
    visitors = JSON.parse(data);
    console.log(`📁 Loaded ${visitors.length} visitors from storage.`);
  } catch (err) {
    console.error("⚠️ Error reading visitors.json:", err);
  }
}

// --- Function to save visitors to file ---
function saveVisitors() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(visitors, null, 2));
  } catch (err) {
    console.error("⚠️ Error saving visitors.json:", err);
  }
}

// --- Nodemailer transporter using Gmail ---
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "kishore.rnaipl@gmail.com", // <-- your gmail
    pass: "xxbwotrbsczgsvue", // <-- app password
  },
});

// --- Endpoint: Submit visitor form ---
app.post("/api/visitor", async (req, res) => {
  try {
    const visitor = {
      id: uuidv4(),
      ...req.body,
      status: "pending",
      timestamp: new Date().toISOString(),
      approvedTime: null,
    };
    visitors.push(visitor);
    saveVisitors(); // save immediately after adding

    const approveLink = `http://localhost:${PORT}/api/visitor-action/${visitor.id}/approve`;
    const declineLink = `http://localhost:${PORT}/api/visitor-action/${visitor.id}/decline`;

    // --- Email to Invitor for Approval ---
    await transporter.sendMail({
      from: `"Visitor Pass System" <kishore.rnaipl@gmail.com>`,
      to: visitor.invitorEmail,
      subject: "Visitor Approval Request",
      html: `
        <h3>Visitor Approval Request</h3>
        <p><strong>Visitor Name:</strong> ${visitor.name}</p>
        <p><strong>Phone:</strong> ${visitor.phone}</p>
        <p><strong>Email:</strong> ${visitor.email}</p>
        <p><strong>Company:</strong> ${visitor.company}</p>
        <p><strong>Purpose:</strong> ${visitor.purpose}</p>
        <p><strong>Expected Time:</strong> ${visitor.expectedTime}</p>
        <p><strong>Gadgets:</strong> ${Array.isArray(visitor.gadgets) ? visitor.gadgets.join(", ") : visitor.gadgets}</p>
        <p><strong>With People:</strong> ${visitor.withPeople}</p>
        <p><strong>People Names:</strong> ${visitor.peopleNames}</p>
        <br/>
        <a href="${approveLink}" style="padding:10px 20px;background-color:green;color:white;text-decoration:none;margin-right:10px;border-radius:5px;">Approve</a>
        <a href="${declineLink}" style="padding:10px 20px;background-color:red;color:white;text-decoration:none;border-radius:5px;">Decline</a>
      `,
    });

    console.log("✅ Approval email sent to invitor:", visitor.invitorEmail);
    res.json({ success: true, message: "Visitor submitted and approval mail sent!" });
  } catch (err) {
    console.error("❌ Error sending email:", err);
    res.status(500).json({ success: false, message: "Error sending email" });
  }
});

// --- Endpoint: Approve / Decline ---
app.get("/api/visitor-action/:id/:action", async (req, res) => {
  const { id, action } = req.params;
  const visitor = visitors.find((v) => v.id === id);
  if (!visitor) return res.send("<h2>Visitor not found.</h2>");

  visitor.status = action === "approve" ? "approved" : "declined";
  visitor.approvedTime = new Date().toISOString();
  saveVisitors(); // save after status change

  console.log(`📩 Visitor ${visitor.name} ${visitor.status}`);

  try {
    if (action === "approve") {
      // ✅ Send mail to SECURITY only when approved
      await transporter.sendMail({
        from: `"Visitor Pass System" <kishore.rnaipl@gmail.com>`,
        to: visitor.securityMail,
        subject: "Approved Visitor Notification",
        html: `
          <h3>Visitor Approved</h3>
          <p><strong>Visitor Name:</strong> ${visitor.name}</p>
          <p><strong>Phone:</strong> ${visitor.phone}</p>
          <p><strong>Email:</strong> ${visitor.email}</p>
          <p><strong>Company:</strong> ${visitor.company}</p>
          <p><strong>Purpose:</strong> ${visitor.purpose}</p>
          <p><strong>Expected Time:</strong> ${visitor.expectedTime}</p>
          <p><strong>Gadgets:</strong> ${Array.isArray(visitor.gadgets) ? visitor.gadgets.join(", ") : visitor.gadgets}</p>
          <p><strong>Gadget Details:</strong> ${visitor.gadgetDetails}</p>
          <p><strong>With People:</strong> ${visitor.withPeople}</p>
          <p><strong>People Names:</strong> ${visitor.peopleNames}</p>
          <p><strong>Invitor:</strong> ${visitor.invitorName} (${visitor.invitorEmail})</p>
          <p><strong>Status:</strong> Approved</p>
        `,
      });
      console.log("✅ Mail sent to security:", visitor.securityMail);
    } else {
      // ❌ Send rejection mail to the VISITOR when declined
      await transporter.sendMail({
        from: `"Visitor Pass System" <kishore.rnaipl@gmail.com>`,
        to: visitor.email, // send to the visitor who filled the form
        subject: "Visitor Pass Rejected",
        html: `
          <h3>Your Visitor Pass Request was Rejected</h3>
          <p>Dear ${visitor.name},</p>
          <p>We regret to inform you that your visitor request to meet <strong>${visitor.invitorName}</strong> has been <strong>rejected</strong>.</p>
          <p><strong>Purpose:</strong> ${visitor.purpose}</p>
          <p><strong>Company:</strong> ${visitor.company}</p>
          <p><strong>Requested Time:</strong> ${visitor.expectedTime}</p>
          <br/>
          <p>Thank you for your understanding.</p>
        `,
      });
      console.log("❌ Rejection mail sent to visitor:", visitor.email);
    }
  } catch (err) {
    console.error("⚠️ Error sending approval/rejection email:", err);
  }

  // --- HTML Response back to browser ---
  res.send(`
    <html>
      <head>
        <title>Visitor ${visitor.status}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 30px; text-align: center; }
          h2 { color: ${action === "approve" ? "green" : "red"}; }
        </style>
      </head>
      <body>
        <h2>Visitor ${visitor.status.toUpperCase()} successfully!</h2>
        <p>An email has been sent to ${action === "approve" ? "Security" : "the Visitor"}.</p>
      </body>
    </html>
  `);
});

// --- Dashboard Endpoints ---
app.get("/api/visitors", (req, res) => res.json(visitors));
app.get("/api/approved-visitors", (req, res) =>
  res.json(visitors.filter((v) => v.status === "approved"))
);

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
