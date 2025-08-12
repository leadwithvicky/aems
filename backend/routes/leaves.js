const express = require('express');
const Leave = require('../models/Leave');
const Employee = require('../models/Employee');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/leaves
// @desc    Get all leaves
// @access  Private (Admin/Superadmin)
router.get('/', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const leaves = await Leave.find()
      .populate('employee', 'firstName lastName email department')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: leaves.length,
      data: leaves
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/leaves/my-leaves
// @desc    Get current user's leaves
// @access  Private
router.get('/my-leaves', auth, async (req, res) => {
  try {
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee) {
      return res.status(404).json({ message: 'Employee profile not found' });
    }

    const leaves = await Leave.find({ employee: employee._id })
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: leaves.length,
      data: leaves
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/leaves/:id
// @desc    Get single leave
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id)
      .populate('employee', 'firstName lastName email department')
      .populate('approvedBy', 'name email');
    
    if (!leave) {
      return res.status(404).json({ message: 'Leave not found' });
    }

    res.json({
      success: true,
      data: leave
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/leaves
// @desc    Create new leave request
// @access  Private
router.post('/', auth, async (req, res) => {
  try {
    const {
      leaveType,
      startDate,
      endDate,
      reason
    } = req.body;

    if (!leaveType || !startDate || !endDate || !reason) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee) {
      return res.status(404).json({ message: 'Employee profile not found' });
    }

    // Calculate days
    const start = new Date(startDate);
    const end = new Date(endDate);
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

    // Check if employee has enough leave balance
    const remainingLeaves = employee.totalLeaves - employee.usedLeaves;
    if (days > remainingLeaves) {
      return res.status(400).json({ 
        message: `Insufficient leave balance. You have ${remainingLeaves} days remaining.` 
      });
    }

    const leave = new Leave({
      employee: employee._id,
      leaveType,
      startDate,
      endDate,
      days,
      reason
    });

    await leave.save();

    res.status(201).json({
      success: true,
      data: leave
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/leaves/:id
// @desc    Update leave request
// @access  Private (Employee can update their own, Admin can update any)
router.put('/:id', auth, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);
    
    if (!leave) {
      return res.status(404).json({ message: 'Leave not found' });
    }

    // Check if user owns this leave or is admin
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee || (leave.employee.toString() !== employee._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin')) {
      return res.status(403).json({ message: 'Not authorized to update this leave' });
    }

    // If status is pending, allow updates
    if (leave.status !== 'pending' && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(400).json({ message: 'Cannot update approved/rejected leave' });
    }

    // Update fields
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined && key !== 'status' && key !== 'approvedBy' && key !== 'approvedDate') {
        leave[key] = req.body[key];
      }
    });

    // Recalculate days if dates changed
    if (req.body.startDate || req.body.endDate) {
      const start = new Date(leave.startDate);
      const end = new Date(leave.endDate);
      leave.days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
    }

    await leave.save();

    res.json({
      success: true,
      data: leave
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/leaves/:id
// @desc    Cancel leave request
// @access  Private (Employee can cancel their own, Admin can cancel any)
router.delete('/:id', auth, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);
    
    if (!leave) {
      return res.status(404).json({ message: 'Leave not found' });
    }

    // Check if user owns this leave or is admin
    const employee = await Employee.findOne({ user: req.user._id });
    if (!employee || (leave.employee.toString() !== employee._id.toString() && req.user.role !== 'admin' && req.user.role !== 'superadmin')) {
      return res.status(403).json({ message: 'Not authorized to cancel this leave' });
    }

    if (leave.status === 'approved') {
      return res.status(400).json({ message: 'Cannot cancel approved leave' });
    }

    await leave.remove();

    res.json({
      success: true,
      message: 'Leave cancelled successfully'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/leaves/:id/approve
// @desc    Approve or reject leave request
// @access  Private (Admin/Superadmin)
router.put('/:id/approve', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const { status, comments } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }

    const leave = await Leave.findById(req.params.id);
    
    if (!leave) {
      return res.status(404).json({ message: 'Leave not found' });
    }

    if (leave.status !== 'pending') {
      return res.status(400).json({ message: 'Leave has already been processed' });
    }

    const employee = await Employee.findById(leave.employee);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    if (status === 'approved') {
      // Check if employee has enough leave balance
      const remainingLeaves = employee.totalLeaves - employee.usedLeaves;
      if (leave.days > remainingLeaves) {
        return res.status(400).json({ 
          message: `Employee has insufficient leave balance. ${remainingLeaves} days remaining.` 
        });
      }

      // Update employee's used leaves
      employee.usedLeaves += leave.days;
      await employee.save();
    }

    leave.status = status;
    leave.approvedBy = req.user._id;
    leave.approvedDate = new Date();
    if (comments) {
      leave.comments = comments;
    }

    await leave.save();

    res.json({
      success: true,
      data: leave
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/leaves/stats
// @desc    Get leave statistics
// @access  Private (Admin/Superadmin)
router.get('/stats', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const totalLeaves = await Leave.countDocuments();
    const pendingLeaves = await Leave.countDocuments({ status: 'pending' });
    const approvedLeaves = await Leave.countDocuments({ status: 'approved' });
    const rejectedLeaves = await Leave.countDocuments({ status: 'rejected' });

    const monthlyStats = await Leave.aggregate([
      {
        $group: {
          _id: {
            year: { $year: '$startDate' },
            month: { $month: '$startDate' }
          },
          totalLeaves: { $sum: 1 },
          approvedLeaves: {
            $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] }
          },
          pendingLeaves: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
          }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 }
    ]);

    res.json({
      success: true,
      data: {
        totalLeaves,
        pendingLeaves,
        approvedLeaves,
        rejectedLeaves,
        monthlyStats
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
