import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET || 'delta_jwt_secret', {
    expiresIn: '7d',
  });
};

/**
 * Custom findOrCreateUser callback for delta-google-authentication
 * Triggered automatically when Google OAuth completes
 */
export const findOrCreateGoogleUser = async (userData) => {
  try {
    let user = await User.findOne({ email: userData.email.toLowerCase() });

    // Determine role (first user in DB or matching ADMIN_EMAILS becomes admin)
    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    if (!user) {
      const userCount = await User.countDocuments();
      const role =
        userCount === 0 || adminEmails.includes(userData.email.toLowerCase())
          ? 'admin'
          : 'user';

      user = await User.create({
        name: userData.name,
        email: userData.email.toLowerCase(),
        googleId: userData.googleId,
        avatar: userData.profilePic || '',
        role,
      });
      console.log(`👤 [Auth] New Google user registered: ${user.email} (${user.role})`);
    } else {
      let updated = false;
      if (!user.googleId) {
        user.googleId = userData.googleId;
        updated = true;
      }
      if (!user.avatar && userData.profilePic) {
        user.avatar = userData.profilePic;
        updated = true;
      }
      if (adminEmails.includes(user.email.toLowerCase()) && user.role !== 'admin') {
        user.role = 'admin';
        updated = true;
      }
      if (updated) await user.save();
    }

    return {
      googleId: user.googleId,
      name: user.name,
      email: user.email,
      profilePic: user.avatar,
      role: user.role,
      _id: user._id,
    };
  } catch (error) {
    console.error('Error in findOrCreateGoogleUser:', error.message);
    throw error;
  }
};

/**
 * Register with Email & Password
 * POST /api/auth/register
 */
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: cleanEmail });

    if (existing) {
      return res.status(400).json({ message: 'An account with this email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const userCount = await User.countDocuments();
    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const role =
      userCount === 0 || adminEmails.includes(cleanEmail) ? 'admin' : 'user';

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      password: hashedPassword,
      role,
    });

    const token = generateToken({
      email: user.email,
      name: user.name,
      role: user.role,
      _id: user._id,
    });

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error('Register error:', error.message);
    res.status(500).json({ message: 'Server error during registration' });
  }
};

/**
 * Login with Email & Password
 * POST /api/auth/login
 */
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail }).select('+password');

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.password) {
      return res.status(400).json({
        message: 'This account was created with Google Login. Please sign in with Google.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Your account has been deactivated. Contact admin.' });
    }

    const token = generateToken({
      email: user.email,
      name: user.name,
      role: user.role,
      _id: user._id,
    });

    res.json({
      message: 'Login successful',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ message: 'Server error during login' });
  }
};

/**
 * Get Current Logged-in User Profile
 * GET /api/auth/me
 */
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Update Logged-in User Preferences
 * PATCH /api/auth/preferences
 */
export const updatePreferences = async (req, res) => {
  try {
    const { name, emailAlertsEnabled } = req.body;
    const updates = {};
    if (name !== undefined && name.trim()) updates.name = name.trim();
    if (emailAlertsEnabled !== undefined) updates.emailAlertsEnabled = Boolean(emailAlertsEnabled);

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password');
    res.json({ message: 'Preferences updated', user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Dedicated Administrator Login (Email & Password Only)
 * POST /api/auth/admin/login
 */
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Admin email and password are required' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const envAdminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const envAdminPassword = process.env.ADMIN_PASSWORD || '';

    let user;

    if (envAdminEmail && envAdminPassword && cleanEmail === envAdminEmail && password === envAdminPassword) {
      user = await User.findOne({ email: cleanEmail });
      if (!user) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        user = await User.create({
          name: process.env.ADMIN_NAME || 'DeltaPing Admin',
          email: cleanEmail,
          password: hashedPassword,
          role: 'admin',
          isActive: true,
        });
      } else if (user.role !== 'admin') {
        user.role = 'admin';
        await user.save();
      }
    } else {
      user = await User.findOne({ email: cleanEmail }).select('+password');
      if (!user || !user.password) {
        return res.status(401).json({ message: 'Invalid administrator credentials' });
      }
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid administrator credentials' });
      }
      if (user.role !== 'admin') {
        return res.status(403).json({ message: 'Access denied: Administrator privileges required' });
      }
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Administrator account is deactivated' });
    }

    const token = generateToken({
      email: user.email,
      name: user.name,
      role: user.role,
      _id: user._id,
    });

    res.json({
      message: 'Administrator authenticated',
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error('Admin login error:', error.message);
    res.status(500).json({ message: 'Server error during admin authentication' });
  }
};

