import { validationResult } from "express-validator";
import Lead from "../models/Lead.js";
import Note from "../models/Note.js";

// @desc    Get all leads with filtering, sorting, pagination
// @route   GET /api/leads
// @access  Private
const getLeads = async (req, res) => {
  try {
    const {
      status,
      source,
      priority,
      search,
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (source) filter.source = source;
    if (priority) filter.priority = priority;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { company: { $regex: search, $options: "i" } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .populate("assignedTo", "name email")
        .populate("createdBy", "name email")
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(parseInt(limit)),
      Lead.countDocuments(filter),
    ]);

    res.json({
      success: true,
      count: leads.length,
      total,
      pages: Math.ceil(total / parseInt(limit)),
      currentPage: parseInt(page),
      leads,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single lead with notes
// @route   GET /api/leads/:id
// @access  Private
const getLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate("assignedTo", "name email")
      .populate("createdBy", "name email");

    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    const notes = await Note.find({ lead: lead._id })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    res.json({ success: true, lead, notes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new lead
// @route   POST /api/leads
// @access  Private
const createLead = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const lead = await Lead.create({ ...req.body, createdBy: req.user.id });

    await lead.populate("createdBy", "name email");

    res
      .status(201)
      .json({ success: true, message: "Lead created successfully.", lead });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update lead
// @route   PUT /api/leads/:id
// @access  Private
const updateLead = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const lead = await Lead.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    })
      .populate("assignedTo", "name email")
      .populate("createdBy", "name email");

    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    res.json({ success: true, message: "Lead updated successfully.", lead });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update lead status only
// @route   PATCH /api/leads/:id/status
// @access  Private
const updateLeadStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ["new", "contacted", "converted", "lost"];

    if (!validStatuses.includes(status)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid status value." });
    }

    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true },
    )
      .populate("assignedTo", "name email")
      .populate("createdBy", "name email");

    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    res.json({
      success: true,
      message: `Lead status updated to "${status}".`,
      lead,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete lead
// @route   DELETE /api/leads/:id
// @access  Private (admin only)
const deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    await Note.deleteMany({ lead: lead._id });
    await lead.deleteOne();

    res.json({
      success: true,
      message: "Lead and associated notes deleted successfully.",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get dashboard stats
// @route   GET /api/leads/stats
// @access  Private
const getStats = async (req, res) => {
  try {
    const [statusStats, sourceStats, totalLeads, recentLeads] =
      await Promise.all([
        Lead.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        Lead.aggregate([{ $group: { _id: "$source", count: { $sum: 1 } } }]),
        Lead.countDocuments(),
        Lead.find()
          .sort({ createdAt: -1 })
          .limit(5)
          .populate("createdBy", "name"),
      ]);

    const stats = {
      total: totalLeads,
      byStatus: statusStats.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      bySource: sourceStats.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      recentLeads,
    };

    res.json({ success: true, stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export {
  getLeads,
  getLead,
  createLead,
  updateLead,
  updateLeadStatus,
  deleteLead,
  getStats,
};
