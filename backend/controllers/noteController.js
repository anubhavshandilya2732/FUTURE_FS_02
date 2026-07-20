import { validationResult } from "express-validator";
import Note from "../models/Note.js";
import Lead from "../models/Lead.js";

// @desc    Get notes for a lead
// @route   GET /api/notes/lead/:leadId
// @access  Private
const getNotesByLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.leadId);
    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    const notes = await Note.find({ lead: req.params.leadId })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    res.json({ success: true, count: notes.length, notes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create note for a lead
// @route   POST /api/notes/lead/:leadId
// @access  Private
const createNote = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const lead = await Lead.findById(req.params.leadId);
    if (!lead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found." });
    }

    const { content, type, followUpDate } = req.body;

    const note = await Note.create({
      lead: req.params.leadId,
      content,
      type,
      followUpDate: followUpDate || null,
      createdBy: req.user.id,
    });

    // Update lead's nextFollowUp if a follow-up date is set
    if (followUpDate) {
      await Lead.findByIdAndUpdate(req.params.leadId, {
        nextFollowUp: followUpDate,
      });
    }

    await note.populate("createdBy", "name email");

    res
      .status(201)
      .json({ success: true, message: "Note added successfully.", note });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update note
// @route   PUT /api/notes/:id
// @access  Private
const updateNote = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res
        .status(404)
        .json({ success: false, message: "Note not found." });
    }

    // Only creator can update
    if (
      note.createdBy.toString() !== req.user.id &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this note.",
      });
    }

    const updatedNote = await Note.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).populate("createdBy", "name email");

    res.json({
      success: true,
      message: "Note updated successfully.",
      note: updatedNote,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete note
// @route   DELETE /api/notes/:id
// @access  Private
const deleteNote = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) {
      return res
        .status(404)
        .json({ success: false, message: "Note not found." });
    }

    if (
      note.createdBy.toString() !== req.user.id &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this note.",
      });
    }

    await note.deleteOne();
    res.json({ success: true, message: "Note deleted successfully." });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all pending follow-ups
// @route   GET /api/notes/follow-ups
// @access  Private
const getFollowUps = async (req, res) => {
  try {
    const notes = await Note.find({
      followUpDate: { $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
      isCompleted: false,
      followUpDate: { $ne: null },
    })
      .populate("lead", "name email status")
      .populate("createdBy", "name")
      .sort({ followUpDate: 1 })
      .limit(20);

    res.json({ success: true, count: notes.length, followUps: notes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export { getNotesByLead, createNote, updateNote, deleteNote, getFollowUps };
