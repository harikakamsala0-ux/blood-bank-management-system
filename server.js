import express from "express";
import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import bodyParser from "body-parser";
import cors from "cors";
import bcrypt from "bcrypt";
import multer from "multer";
import path from "path";
import fs from "fs"; 
import { fileURLToPath } from 'url';

const app = express();
const PORT = process.env.PORT || 3001;


app.use(bodyParser.json());
app.use(cors({ origin: "http://localhost:3000" }));



mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Connection Error:", err));

// Nodemailer setup
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// SCHEMAS
const contactSchema = new mongoose.Schema({
  name: String,
  email: String,
  message: String,
});

const donorSchema = new mongoose.Schema({
  name: String,
  email: String,
  contact: String,
  age: Number,
  bloodGroup: String,
  quantity: Number,
});

const acceptorSchema = new mongoose.Schema({
  name: String,
  email: String,
  contact: String,
  bloodGroup: String,
  quantity: Number,
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
});

const bloodInventorySchema = new mongoose.Schema({
  bloodGroup: { type: String, required: true },
  quantity: { type: Number, required: true, default: 0, min: 0 },
});

const userSchema = new mongoose.Schema({
  email: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['donor', 'acceptor'], default: 'donor' }
});

const adminSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});

const hospitalRequestSchema = new mongoose.Schema({
  hospitalName: String,
  contactPerson: String,
  email: String,
  phone: String,
  address: String,
  bloodGroup: String,
  quantity: Number,
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" }
});
const approvedHospitalSchema = new mongoose.Schema({
  name: String,
  email: String,
  phone: String,
  address: String,
  proofFilename: String
});

const rejectedHospitalSchema = new mongoose.Schema({
  name: String,
  email: String,
  phone: String,
  address: String,
  proofFilename: String
});

const removedHospitalSchema = new mongoose.Schema({
  name: String,
  email: String,
  phone: String,
  address: String,
  proofFilename: String,
  removedAt: { type: Date, default: Date.now }
});

const approvedAcceptorSchema = new mongoose.Schema({
  name: String,
  email: String,
  contact: String,
  bloodGroup: String,
  quantity: Number,
  approvedAt: { type: Date, default: Date.now }
});

const rejectedAcceptorSchema = new mongoose.Schema({
  name: String,
  email: String,
  contact: String,
  bloodGroup: String,
  quantity: Number,
  rejectedAt: { type: Date, default: Date.now }
});

// Blood request by hospital - main request schema
const bloodHospitalRequestSchema = new mongoose.Schema({
  hospitalName: String,
  email: String,
  phone: String,
  address: String,
  bloodGroup: String,
  quantity: Number,
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" }
});

// Approved blood requests
const bloodHospitalApprovedSchema = new mongoose.Schema({
  hospitalName: String,
  email: String,
  phone: String,
  address: String,
  bloodGroup: String,
  quantity: Number
}, { timestamps: true }); // Add timestamps


// Rejected blood requests
const bloodHospitalRejectedSchema = new mongoose.Schema({
  hospitalName: String,
  email: String,
  phone: String,
  address: String,
  bloodGroup: String,
  quantity: Number
}, { timestamps: true }); // Add timestamps

const BloodHospitalRequest = mongoose.model("BloodHospitalRequest", bloodHospitalRequestSchema);
const BloodHospitalApproved = mongoose.model("BloodHospitalApproved", bloodHospitalApprovedSchema);
const BloodHospitalRejected = mongoose.model("BloodHospitalRejected", bloodHospitalRejectedSchema);


const RemovedHospital = mongoose.model("RemovedHospital", removedHospitalSchema);
const ApprovedAcceptor = mongoose.model("ApprovedAcceptor", approvedAcceptorSchema);
const RejectedAcceptor = mongoose.model("RejectedAcceptor", rejectedAcceptorSchema);
const RejectedHospital = mongoose.model("RejectedHospital", rejectedHospitalSchema);
const ApprovedHospital = mongoose.model("ApprovedHospital", approvedHospitalSchema);

// MODELS
const Contact = mongoose.model("Contact", contactSchema);
const Donor = mongoose.model("Donor", donorSchema);
const Acceptor = mongoose.model("Acceptor", acceptorSchema);
const BloodInventory = mongoose.model("BloodInventory", bloodInventorySchema);
const User = mongoose.model("User", userSchema);
const Admin = mongoose.model("Admin", adminSchema);
const HospitalRequest = mongoose.model("HospitalRequest", hospitalRequestSchema);

// Ensure default admins exist
const initAdmins = async () => {
  const admins = [
    { email: "greeshmap116@gmail.com", password: "Abcd@1234" },
    { email: "harikakamsala0@gmail.com", password: "Abcd@1234" },
  ];

  for (const { email, password } of admins) {
    const existing = await Admin.findOne({ email });
    if (!existing) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await Admin.create({ email, password: hashedPassword });
      console.log(`✅ Admin created: ${email}`);
    }
  }
};
initAdmins();

// ROUTES

// Contact
app.post("/api/contact", async (req, res) => {
  const { name, email, message } = req.body;
  try {
    const newContact = new Contact({ name, email, message });
    await newContact.save();

    await transporter.sendMail({
      from: `"Blood Bank Contact Form" <${process.env.EMAIL_USER}>`,
      to: "greeshmap116@gmail.com",
      subject: "New Contact Form Submission",
      text: `Name: ${name}\nEmail: ${email}\nMessage: ${message}`,
    });

    res.status(200).json({ success: true, message: "Message sent successfully!" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to send message." });
  }
});

// Signup
app.post('/api/signup', async (req, res) => {
  const { email, password, role } = req.body;
  try {
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'User already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({ email, password: hashedPassword, role });
    await newUser.save();

    res.status(201).json({ message: 'Signup successful', user: newUser });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    // Check if user exists in User collection
    let user = await User.findOne({ email });

    // If not found, check in Admin collection
    if (!user) {
      const admin = await Admin.findOne({ email });
      if (!admin) return res.status(401).json({ error: "Invalid email or password" });

      const isAdminMatch = await bcrypt.compare(password, admin.password);
      if (!isAdminMatch) return res.status(401).json({ error: "Invalid email or password" });

      return res.status(200).json({
        message: "Login successful",
        user: { email, role: "admin" }
      });
    }

    // Validate user password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: "Invalid email or password" });

    // Successful login for non-admin users
    return res.status(200).json({
      message: "Login successful",
      user: { email: user.email, role: user.role }
    });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});


// Get user roles
app.get("/api/user-roles", async (req, res) => {
  let { email } = req.query;
  email = email.trim().toLowerCase();

  try {
    const roles = [];
    if (await Admin.findOne({ email })) roles.push("admin");
    if (await Donor.exists({ email })) roles.push("donor");
    if (await Acceptor.exists({ email })) roles.push("acceptor");

    res.status(200).json({ roles });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch roles" });
  }
});

// Donor form
app.post("/api/donor", async (req, res) => {
  try {
    let { name, email, contact, age, bloodGroup, quantity } = req.body;
    email = email.trim().toLowerCase();
    quantity = Number(quantity);
    bloodGroup = bloodGroup.trim().toUpperCase();

    if (isNaN(quantity) || quantity <= 0) {
      return res.status(400).json({ success: false, message: "Invalid quantity" });
    }

    if (await Donor.findOne({ email })) {
      return res.status(400).json({ success: false, message: "Donor already registered" });
    }

    const newDonor = new Donor({ name, email, contact, age, bloodGroup, quantity });
    await newDonor.save();

    const blood = await BloodInventory.findOne({ bloodGroup });
    if (blood) {
      blood.quantity += quantity;
      await blood.save();
    } else {
      await BloodInventory.create({ bloodGroup, quantity });
    }

    await transporter.sendMail({
      from: `"Blood Donation" <${process.env.EMAIL_USER}>`,
      to: "greeshmap116@gmail.com",
      subject: "New Blood Donor Submission",
      text: `Name: ${name}\nEmail: ${email}\nContact: ${contact}\nAge: ${age}\nBlood Group: ${bloodGroup}\nQuantity: ${quantity} L`,
    });

    const updatedInventory = await BloodInventory.find();
    res.status(200).json({ success: true, message: "Donor data submitted", inventory: updatedInventory });
  } catch (err) {
    res.status(500).json({ success: false, message: "Submission failed" });
  }
});

// Get all donors
app.get("/api/donors", async (req, res) => {
  try {
    const donors = await Donor.find();
    res.status(200).json(donors);
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch donors." });
  }
});

// Acceptor form
app.post("/api/acceptor", async (req, res) => {
  try {
    let { name, email, contact, bloodGroup, quantity } = req.body;
    email = email.trim().toLowerCase();
    quantity = Number(quantity);
    bloodGroup = bloodGroup.trim().toUpperCase();

    if (isNaN(quantity) || quantity <= 0) {
      return res.status(400).json({ success: false, message: "Invalid quantity" });
    }

    //if (await Acceptor.findOne({ email })) {
      //return res.status(400).json({ success: false, message: "Acceptor already registered" });
    //}

    const newRequest = new Acceptor({ name, email, contact, bloodGroup, quantity });
    await newRequest.save();

    await transporter.sendMail({
      from: `"Blood Request" <${process.env.EMAIL_USER}>`,
      to: "greeshmap116@gmail.com",
      subject: "New Blood Request",
      text: `Name: ${name}\nEmail: ${email}\nContact: ${contact}\nBlood Group: ${bloodGroup}\nQuantity: ${quantity} L`,
    });

    const updatedInventory = await BloodInventory.find();
    res.status(200).json({ success: true, message: "Request submitted", inventory: updatedInventory });
  } catch (err) {
    res.status(500).json({ success: false, message: "Submission failed" });
  }
});

// Get all acceptors
app.get("/api/acceptors", async (req, res) => {
  try {
    const requests = await Acceptor.find();
    res.status(200).json(requests);
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch requests" });
  }
});
app.get("/api/approved-acceptors", async (req, res) => {
  try {
    const list = await ApprovedAcceptor.find().sort({ approvedAt: -1 });
    res.status(200).json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch approved acceptors" });
  }
});

app.get("/api/rejected-acceptors", async (req, res) => {
  try {
    const list = await RejectedAcceptor.find().sort({ rejectedAt: -1 });
    res.status(200).json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch rejected acceptors" });
  }
});

// Update acceptor request status
app.patch("/api/acceptor/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const request = await Acceptor.findById(id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found" });

    const blood = await BloodInventory.findOne({ bloodGroup: request.bloodGroup });

    if (status === "approved") {
      if (!blood || blood.quantity < request.quantity) {
        return res.status(400).json({ success: false, message: "Not enough blood available" });
      }
      blood.quantity -= request.quantity;
      await blood.save();

      // Save to approved schema
      await ApprovedAcceptor.create({
        name: request.name,
        email: request.email,
        contact: request.contact,
        bloodGroup: request.bloodGroup,
        quantity: request.quantity,
      });
    }

    if (status === "rejected") {
      // Save to rejected schema
      await RejectedAcceptor.create({
        name: request.name,
        email: request.email,
        contact: request.contact,
        bloodGroup: request.bloodGroup,
        quantity: request.quantity,
      });
    }

    request.status = status;
    await request.save();

    // Compose email
    let subject = "", text = "";
    if (status === "approved") {
      subject = "Blood Request Approved";
      text = `Dear ${request.name},\n\nYour request for ${request.quantity} L of ${request.bloodGroup} blood has been approved.`;
    } else if (status === "rejected") {
      subject = "Blood Request Rejected";
      text = `Dear ${request.name},\n\nWe regret to inform you that your request for ${request.bloodGroup} blood was rejected.`;
    }

    // Email to the user
    await transporter.sendMail({
      from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
      to: request.email,
      subject,
      text,
    });

    // Email to all admins
    const admins = await Admin.find({}, "email");
    const adminEmails = admins.map(admin => admin.email);

    await transporter.sendMail({
      from: `"Blood Bank System" <${process.env.EMAIL_USER}>`,
      to: adminEmails,
      subject: `Acceptor Request ${status.toUpperCase()} - ${request.name}`,
      html: `
        <p>You have <strong>${status}</strong> the following blood request:</p>
        <ul>
          <li><strong>Name:</strong> ${request.name}</li>
          <li><strong>Email:</strong> ${request.email}</li>
          <li><strong>Contact:</strong> ${request.contact}</li>
          <li><strong>Blood Group:</strong> ${request.bloodGroup}</li>
          <li><strong>Quantity:</strong> ${request.quantity} L</li>
        </ul>
      `,
    });

    res.status(200).json({ success: true, message: `Request ${status}` });
  } catch (err) {
    console.error("Error updating acceptor status:", err);
    res.status(500).json({ success: false, message: "Failed to update request" });
  }
});

// Get all hospital requests
app.get("/api/hospital-requests", async (req, res) => {
  try {
    const requests = await HospitalRequest.find();
    res.status(200).json(requests);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch hospital requests" });
  }
});


const uploadPath = "uploads";
if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadPath),
  filename: (req, file, cb) =>
    cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({ storage });

// Route to register hospital
app.post("/api/hospitals/register", upload.single("proof"), async (req, res) => {
  const { name, email, phone, address } = req.body;

  try {
    const newReq = new HospitalRequest({
      hospitalName: name,
      email,
      phone,
      address,
      proofFilename: req.file.filename,
    });

    await newReq.save();

    await transporter.sendMail({
      from: `"Hospital Registration" <${process.env.EMAIL_USER}>`,
      to: "greeshmap116@gmail.com",
      subject: "New Hospital Registration",
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\nAddress: ${address}`,
    });

    res.status(200).json({ success: true, message: "Request submitted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to register hospital" });
  }
});


// Approve hospital
app.post("/api/hospitals/approve/:id", async (req, res) => {
  try {
    const reqDoc = await HospitalRequest.findById(req.params.id);
    if (!reqDoc) return res.status(404).json({ error: "Not found" });
    if (reqDoc.status !== "pending") return res.status(400).json({ message: "Already processed" });

    const newApproved = new ApprovedHospital({
      name: reqDoc.hospitalName,
      email: reqDoc.email,
      phone: reqDoc.phone,
      address: reqDoc.address,
      proofFilename: reqDoc.proofFilename,
    });

    await newApproved.save();
    reqDoc.status = "approved";
    await reqDoc.save();

    await sendStatusEmail(reqDoc, "approved");

    res.status(200).json({ message: "Approved and notified" });
  } catch (err) {
    res.status(500).json({ error: "Approval failed" });
  }
});


// Reject hospital
app.post("/api/hospitals/reject/:id", async (req, res) => {
  try {
    const reqDoc = await HospitalRequest.findById(req.params.id);
    if (!reqDoc) return res.status(404).json({ error: "Not found" });
    if (reqDoc.status !== "pending") return res.status(400).json({ message: "Already processed" });

    const newRejected = new RejectedHospital({
      name: reqDoc.hospitalName,
      email: reqDoc.email,
      phone: reqDoc.phone,
      address: reqDoc.address,
      proofFilename: reqDoc.proofFilename,
    });

    await newRejected.save();
    reqDoc.status = "rejected";
    await reqDoc.save();

    await sendStatusEmail(reqDoc, "rejected");

    res.status(200).json({ message: "Rejected and notified" });
  } catch (err) {
    res.status(500).json({ error: "Rejection failed" });
  }
});



app.get("/api/hospitals/requests", async (req, res) => {
  try {
    const requests = await HospitalRequest.find();
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: "Error fetching requests" });
  }
});

// Get all approved hospitals
// FIX: Fetch from ApprovedHospital instead of HospitalRequest
app.get("/api/hospitals/approved", async (req, res) => {
  try {
    const approvedHospitals = await ApprovedHospital.find();
    res.status(200).json(approvedHospitals);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch approved hospitals" });
  }
});

app.get("/api/hospitals/rejected", async (req, res) => {
  try {
    const rejectedHospitals = await RejectedHospital.find();
    res.status(200).json(rejectedHospitals);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch rejected hospitals" });
  }
});


const sendStatusEmail = async (hospital, status) => {
  const admins = await Admin.find({}, "email");
  const adminEmails = admins.map(admin => admin.email);

  const subject = `Hospital Request ${status.toUpperCase()}`;

  // Email to Hospital
  const hospitalHtml = `
    <p>Dear ${hospital.hospitalName || hospital.name},</p>
    <p>Your hospital request has been <strong>${status}</strong>.</p>
    <p>Details:</p>
    <ul>
      <li><strong>Name:</strong> ${hospital.hospitalName || hospital.name}</li>
      <li><strong>Email:</strong> ${hospital.email}</li>
      <li><strong>Phone:</strong> ${hospital.phone}</li>
      <li><strong>Address:</strong> ${hospital.address}</li>
    </ul>
  `;

  await transporter.sendMail({
    from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
    to: hospital.email,
    subject,
    html: hospitalHtml,
  });

  // Email to Admins
  const adminHtml = `
    <p>You have <strong>${status}</strong> the hospital request.</p>
    <p>Details:</p>
    <ul>
      <li><strong>Name:</strong> ${hospital.hospitalName || hospital.name}</li>
      <li><strong>Email:</strong> ${hospital.email}</li>
      <li><strong>Phone:</strong> ${hospital.phone}</li>
      <li><strong>Address:</strong> ${hospital.address}</li>
    </ul>
  `;

  await transporter.sendMail({
    from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
    to: adminEmails,
    subject: `Admin Action: Hospital ${status.toUpperCase()}`,
    html: adminHtml,
  });
};

app.delete("/api/hospitals/remove/:id", async (req, res) => {
  try {
    const hospital = await ApprovedHospital.findById(req.params.id);
    if (!hospital) return res.status(404).json({ error: "Hospital not found" });

    // Move to RemovedHospital collection
    await RemovedHospital.create({
      name: hospital.name,
      email: hospital.email,
      phone: hospital.phone,
      address: hospital.address,
      proofFilename: hospital.proofFilename
    });

    // Delete from approved
    await ApprovedHospital.findByIdAndDelete(req.params.id);

    // Send removal emails
    await sendRemovalEmail(hospital);

    res.status(200).json({ message: "Hospital removed and emails sent" });
  } catch (err) {
    console.error("Failed to remove hospital:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});


app.get("/api/hospitals/removed", async (req, res) => {
  try {
    const removed = await RemovedHospital.find().sort({ removedAt: -1 });
    res.status(200).json(removed);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch removed hospitals" });
  }
});


const sendRemovalEmail = async (hospital) => {
  const admins = await Admin.find({}, "email");
  const adminEmails = admins.map(admin => admin.email);

  const subject = `Hospital Removed from Blood Bank`;

  // Email to Hospital
  const userHtml = `
    <p>Dear ${hospital.name},</p>
    <p>We regret to inform you that your hospital has been removed from the blood bank registry.</p>
    <p><strong>Details:</strong></p>
    <ul>
      <li><strong>Name:</strong> ${hospital.name}</li>
      <li><strong>Email:</strong> ${hospital.email}</li>
      <li><strong>Phone:</strong> ${hospital.phone}</li>
      <li><strong>Address:</strong> ${hospital.address}</li>
    </ul>
    <p>For further information, please contact the administrator.</p>
  `;

  await transporter.sendMail({
    from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
    to: hospital.email,
    subject,
    html: userHtml,
  });

  // Email to Admins
  const adminHtml = `
    <p>You have successfully removed the following hospital from the approved list:</p>
    <ul>
      <li><strong>Name:</strong> ${hospital.name}</li>
      <li><strong>Email:</strong> ${hospital.email}</li>
      <li><strong>Phone:</strong> ${hospital.phone}</li>
      <li><strong>Address:</strong> ${hospital.address}</li>
    </ul>
  `;

  await transporter.sendMail({
    from: `"Blood Bank System" <${process.env.EMAIL_USER}>`,
    to: adminEmails,
    subject: `Admin Action: Hospital Removed`,
    html: adminHtml,
  });
};
app.post("/api/blood-hospital/request", async (req, res) => {
  const { hospitalName, email, phone, address, bloodGroup, quantity } = req.body;

  if (!hospitalName || !email || !bloodGroup || !quantity) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const newRequest = new BloodHospitalRequest({
      hospitalName,
      email,
      phone,
      address,
      bloodGroup,
      quantity,
      status: "pending" // 🔴 This is critical!
    });
    

    await newRequest.save();

    // ✅ Send email to the hospital (user)
    await transporter.sendMail({
      from: `"Blood Bank Request" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Blood Request Submitted",
      html: `<p>Your request for ${quantity} L of ${bloodGroup} has been submitted and is pending approval.</p>`,
    });

    // ✅ Send email to all admins
    const admins = await Admin.find();
    const adminEmails = admins.map(admin => admin.email);

    await transporter.sendMail({
      from: `"Blood Bank Request" <${process.env.EMAIL_USER}>`,
      to: adminEmails,
      subject: "🩸 New Blood Request (Hospital)",
      html: `
        <h2 style="color: red;">New Blood Request from a Registered Hospital</h2>
        <ul>
          <li><strong>Hospital Name:</strong> ${hospitalName}</li>
          <li><strong>Email:</strong> ${email}</li>
          <li><strong>Phone:</strong> ${phone}</li>
          <li><strong>Address:</strong> ${address}</li>
          <li><strong>Blood Group:</strong> ${bloodGroup}</li>
          <li><strong>Quantity:</strong> ${quantity} L</li>
        </ul>
      `,
    });
    

    res.status(200).json({ success: true, message: "Blood request submitted" });
  } catch (err) {
    console.error("Failed to process blood hospital request:", err);
    res.status(500).json({ error: "Submission failed" });
  }
});

app.get("/api/blood-hospital/requests", async (req, res) => {
  try {
    const requests = await BloodHospitalRequest.find().sort({ createdAt: -1 });
    res.status(200).json(requests);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch blood hospital requests" });
  }
});



app.post("/api/blood-hospital/approve/:id", async (req, res) => {
  try {
    const request = await BloodHospitalRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    request.status = "approved";
    await request.save();

    await BloodHospitalApproved.create({ ...request._doc });

    const admins = await Admin.find();
    const adminEmails = admins.map(admin => admin.email);

    // Email to user
    await transporter.sendMail({
      from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
      to: request.email,
      subject: "Your Blood Request Approved",
      html: `<p>Your blood request for ${request.quantity} L of ${request.bloodGroup} has been approved.</p>`,
    });

    // Email to admins
    await transporter.sendMail({
      from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
      to: adminEmails,
      subject: `Approved Blood Request for ${request.hospitalName}`,
      html: `<p>You approved the blood request for ${request.quantity} L of ${request.bloodGroup} from ${request.hospitalName} (${request.email})</p>`,
    });

    res.status(200).json({ message: "Request approved" });
  } catch (err) {
    res.status(500).json({ error: "Approval failed" });
  }
});


app.post("/api/blood-hospital/reject/:id", async (req, res) => {
  try {
    const request = await BloodHospitalRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    request.status = "rejected";
    await request.save();

    await BloodHospitalRejected.create({ ...request._doc });

    const admins = await Admin.find();
    const adminEmails = admins.map(admin => admin.email);

    // Email to user
    await transporter.sendMail({
      from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
      to: request.email,
      subject: "Your Blood Request Rejected",
      html: `<p>We regret to inform you that your blood request for ${request.bloodGroup} has been rejected.</p>`,
    });

    // Email to admins
    await transporter.sendMail({
      from: `"Blood Bank" <${process.env.EMAIL_USER}>`,
      to: adminEmails,
      subject: `Rejected Blood Request for ${request.hospitalName}`,
      html: `<p>You rejected the blood request for ${request.bloodGroup} from ${request.hospitalName} (${request.email})</p>`,
    });

    res.status(200).json({ message: "Request rejected" });
  } catch (err) {
    res.status(500).json({ error: "Rejection failed" });
  }
});

// Get Approved Hospital Blood Requests
app.get("/api/blood-hospital/approved", async (req, res) => {
  try {
    const list = await BloodHospitalApproved.find().sort({ createdAt: -1 });
    res.status(200).json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch approved requests" });
  }
});

// Get Rejected Hospital Blood Requests
app.get("/api/blood-hospital/rejected", async (req, res) => {
  try {
    const list = await BloodHospitalRejected.find().sort({ createdAt: -1 });
    res.status(200).json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch rejected requests" });
  }
});
app.get("/api/blood-inventory", async (req, res) => {
  try {
    const inventory = await BloodInventory.find();
    res.status(200).json(inventory);
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch inventory" });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
