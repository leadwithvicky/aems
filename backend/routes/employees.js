const express = require('express');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/employees
// @desc    Get all employees
// @access  Private (Admin/Superadmin)
router.get('/', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const employees = await Employee.find()
      .populate('user', 'name email role')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      count: employees.length,
      data: employees
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/employees/:id
// @desc    Get single employee
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id)
      .populate('user', 'name email role');
    
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    res.json({
      success: true,
      data: employee
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/employees
// @desc    Create new employee
// @access  Private (Admin/Superadmin)
router.post('/', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const {
      user,
      firstName,
      lastName,
      email,
      phone,
      department,
      position,
      salary,
      hireDate,
      address,
      emergencyContact,
      bankDetails
    } = req.body;

    // Check if user exists
    const userExists = await User.findById(user);
    if (!userExists) {
      return res.status(400).json({ message: 'User not found' });
    }

    // Check if employee already exists for this user
    const existingEmployee = await Employee.findOne({ user });
    if (existingEmployee) {
      return res.status(400).json({ message: 'Employee already exists for this user' });
    }

    const employee = new Employee({
      user,
      firstName,
      lastName,
      email,
      phone,
      department,
      position,
      salary,
      hireDate,
      address,
      emergencyContact,
      bankDetails
    });

    await employee.save();

    res.status(201).json({
      success: true,
      data: employee
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/employees/:id
// @desc    Update employee
// @access  Private (Admin/Superadmin)
router.put('/:id', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Update fields
    Object.keys(req.body).forEach(key => {
      if (req.body[key] !== undefined) {
        employee[key] = req.body[key];
      }
    });

    await employee.save();

    res.json({
      success: true,
      data: employee
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/employees/:id
// @desc    Delete employee
// @access  Private (Admin/Superadmin)
router.delete('/:id', auth, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    await employee.remove();

    res.json({
      success: true,
      message: 'Employee removed successfully'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/employees/department/:department
// @desc    Get employees by department
// @access  Private
router.get('/department/:department', auth, async (req, res) => {
  try {
    const employees = await Employee.find({ department: req.params.department })
      .populate('user', 'name email role');
    
    res.json({
      success: true,
      count: employees.length,
      data: employees
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/employees/user/me
// @desc    Get current user's employee profile
// @access  Private
router.get('/user/me', auth, async (req, res) => {
  try {
    const employee = await Employee.findOne({ user: req.user._id })
      .populate('user', 'name email role');
    
    if (!employee) {
      return res.status(404).json({ message: 'Employee profile not found' });
    }

    res.json({
      success: true,
      data: employee
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
