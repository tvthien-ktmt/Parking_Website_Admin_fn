// API Configuration
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
export const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:5000";

// App Configuration
export const APP_NAME = import.meta.env.VITE_APP_NAME || "Smart Parking Admin";
export const COMPANY_NAME =
  import.meta.env.VITE_COMPANY_NAME || "Công ty TNHH Bãi Đỗ Xe";

// Parking Session Status
export const PARKING_STATUS = {
  IN_PARKING: "IN_PARKING",
  WAIT_PAYMENT: "WAIT_PAYMENT",
  PAID: "PAID",
  UNPAID: "UNPAID",
  DEBT: "DEBT",
};

// Parking Session Status Labels
export const PARKING_STATUS_LABELS = {
  [PARKING_STATUS.IN_PARKING]: "Đang gửi",
  [PARKING_STATUS.WAIT_PAYMENT]: "Chờ thanh toán",
  [PARKING_STATUS.PAID]: "Đã thanh toán",
  [PARKING_STATUS.UNPAID]: "Chưa thanh toán",
  [PARKING_STATUS.DEBT]: "Còn nợ",
};

// Vehicle Types (khớp với backend)
export const VEHICLE_TYPES = {
  CAR: "car",
  MOTORCYCLE: "motorcycle",
  MOTORBIKE: "motorcycle", // Alias
  TRUCK: "truck",
  BUS: "bus",
  BICYCLE: "bicycle",
  OTHER: "other",
};

// Vehicle Type Labels
export const VEHICLE_TYPE_LABELS = {
  car: "Ô tô",
  motorcycle: "Xe máy",
  motorbike: "Xe máy",
  truck: "Xe tải",
  bus: "Xe bus",
  bicycle: "Xe đạp",
  other: "Khác",
};

// Vehicle Type Icons
export const VEHICLE_TYPE_ICONS = {
  car: "🚗",
  motorcycle: "🏍️",
  motorbike: "🏍️",
  truck: "🚚",
  bus: "🚌",
  bicycle: "🚲",
  other: "🚙",
};

// Pricing Configuration (VND) - matches backend calculateParkingFee
export const PRICING = {
  [VEHICLE_TYPES.MOTORCYCLE]: {
    first_hour: 5000,
    per_30min: 2000,
  },
  [VEHICLE_TYPES.CAR]: {
    first_hour: 10000,
    per_30min: 5000,
  },
  [VEHICLE_TYPES.TRUCK]: {
    first_hour: 20000,
    per_30min: 10000,
  },
  [VEHICLE_TYPES.BUS]: {
    first_hour: 30000,
    per_30min: 15000,
  },
  [VEHICLE_TYPES.BICYCLE]: {
    first_hour: 2000,
    per_30min: 1000,
  },
  [VEHICLE_TYPES.OTHER]: {
    first_hour: 15000,
    per_30min: 7000,
  },
};

// Time Block (hours) - kept for backward compat
export const TIME_BLOCK_HOURS = 2;

// Date/Time Formats
export const DATE_FORMAT = "dd/MM/yyyy";
export const TIME_FORMAT = "HH:mm";
export const DATETIME_FORMAT = "dd/MM/yyyy HH:mm";
export const DATETIME_FULL_FORMAT = "dd/MM/yyyy HH:mm:ss";

// Local Storage Keys
export const STORAGE_KEYS = {
  AUTH_TOKEN: "parking_auth_token",
  USER_INFO: "parking_user_info",
  REMEMBER_ME: "parking_remember_me",
};

// Default Demo Credentials
export const DEMO_CREDENTIALS = {
  username: "admin",
  password: "admin123",
};

// Toast Types
export const TOAST_TYPES = {
  SUCCESS: "success",
  ERROR: "error",
  INFO: "info",
  WARNING: "warning",
};

// Tab Names
export const TAB_NAMES = {
  DASHBOARD: "dashboard",
  PARKING: "parking",
  PAID: "paid",
  DEBT: "debt",
};

// WebSocket Events
export const WS_EVENTS = {
  CONNECT: "connect",
  DISCONNECT: "disconnect",
  SESSION_CREATED: "session:created",
  SESSION_UPDATED: "session:updated",
  SESSION_DELETED: "session:deleted",
  PAYMENT_RECEIVED: "payment:received",
  PAYMENT_SUCCESS: "payment:success",
  DEBT_ADDED: "debt:added",
};

// Auto Refresh Intervals (milliseconds)
export const REFRESH_INTERVALS = {
  PARKING_TABLE: 30000, // 30 seconds
  STATS: 60000, // 1 minute
  CLOCK: 1000, // 1 second
};

// Pagination
export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

// Validation Regex
export const VALIDATION_REGEX = {
  PLATE_NUMBER: /^[0-9]{2}[A-Z]{1,2}-?\d{4,5}$/i,
  PHONE: /^(0|\+84)[0-9]{9}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
};

// Error Messages
export const ERROR_MESSAGES = {
  NETWORK_ERROR: "Lỗi kết nối mạng. Vui lòng thử lại.",
  UNAUTHORIZED: "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  NOT_FOUND: "Không tìm thấy dữ liệu.",
  SERVER_ERROR: "Lỗi máy chủ. Vui lòng thử lại sau.",
  VALIDATION_ERROR: "Dữ liệu không hợp lệ.",
  INVALID_CREDENTIALS: "Tên đăng nhập hoặc mật khẩu không chính xác.",
  PLATE_EXISTS: "Xe này đang gửi trong bãi.",
  PLATE_HAS_DEBT: "Xe này còn nợ cước.",
};

// Success Messages
export const SUCCESS_MESSAGES = {
  LOGIN_SUCCESS: "Đăng nhập thành công!",
  LOGOUT_SUCCESS: "Đăng xuất thành công!",
  VEHICLE_ADDED: "Đã thêm xe vào bãi.",
  VEHICLE_ADDED_AI: "🤖 AI phát hiện xe mới vào bãi!",
  VEHICLE_EXIT_AI: "🤖 AI phát hiện xe ra - Đã tính phí!",
  PAYMENT_SUCCESS: "Thanh toán thành công!",
  DEBT_COLLECTED: "Đã thu nợ thành công!",
  SESSION_UPDATED: "Cập nhật thành công!",
};

// Chart Colors
export const CHART_COLORS = {
  primary: "#3b82f6",
  success: "#10b981",
  danger: "#ef4444",
  warning: "#f59e0b",
  info: "#06b6d4",
  purple: "#8b5cf6",
  pink: "#ec4899",
  gray: "#6b7280",
};

// Camera IDs
export const CAMERA_IDS = {
  ENTRANCE: "CAM_ENTRY_01",
  EXIT: "CAM_EXIT_01",
  TEST: "CAM_TEST",
};

// Session Source (để phân biệt xe từ AI hay thêm manual)
export const SESSION_SOURCE = {
  MANUAL: "manual",
  AI_CAMERA: "ai_camera",
  WEB_ADMIN: "web_admin",
};

// Max Records
export const MAX_RECORDS = 999;

// QR Code Configuration
export const QR_CONFIG = {
  width: 160,
  height: 160,
  margin: 1,
  color: {
    dark: "#000000",
    light: "#ffffff",
  },
};

export default {
  API_BASE_URL,
  WS_URL,
  APP_NAME,
  COMPANY_NAME,
  PARKING_STATUS,
  PARKING_STATUS_LABELS,
  VEHICLE_TYPES,
  VEHICLE_TYPE_LABELS,
  VEHICLE_TYPE_ICONS,
  PRICING,
  TIME_BLOCK_HOURS,
  STORAGE_KEYS,
  DEMO_CREDENTIALS,
  TOAST_TYPES,
  TAB_NAMES,
  WS_EVENTS,
  REFRESH_INTERVALS,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
  VALIDATION_REGEX,
  CHART_COLORS,
  QR_CONFIG,
};
