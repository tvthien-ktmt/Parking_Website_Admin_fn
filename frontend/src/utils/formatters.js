import {
  format,
  parseISO,
  differenceInHours,
  differenceInMinutes,
} from "date-fns";
import { vi } from "date-fns/locale";
import { PRICING, VEHICLE_TYPE_LABELS, VEHICLE_TYPE_ICONS } from "./constants";

/**
 * Format currency to Vietnamese Dong
 * @param {number} amount - Amount to format
 * @returns {string} Formatted currency string
 */
export const formatCurrency = (amount) => {
  const num = parseFloat(amount);
  if (isNaN(num)) return "0đ";
  return new Intl.NumberFormat("vi-VN").format(num) + "đ";
};

/**
 * Format date to Vietnamese format
 * @param {string|Date} date - Date to format
 * @param {string} formatStr - Format string (default: 'dd/MM/yyyy')
 * @returns {string} Formatted date string
 */
export const formatDate = (date, formatStr = "dd/MM/yyyy") => {
  if (!date) return "--";
  try {
    const dateObj = typeof date === "string" ? parseISO(date) : date;
    return format(dateObj, formatStr, { locale: vi });
  } catch (error) {
    console.error("Error formatting date:", error);
    return "--";
  }
};

/**
 * Format time to Vietnamese format
 * @param {string|Date} date - Date to format
 * @param {string} formatStr - Format string (default: 'HH:mm')
 * @returns {string} Formatted time string
 */
export const formatTime = (date, formatStr = "HH:mm") => {
  if (!date) return "--";
  try {
    const dateObj = typeof date === "string" ? parseISO(date) : date;
    return format(dateObj, formatStr, { locale: vi });
  } catch (error) {
    console.error("Error formatting time:", error);
    return "--";
  }
};

/**
 * Format datetime to Vietnamese format
 * @param {string|Date} date - Date to format
 * @param {string} formatStr - Format string (default: 'dd/MM/yyyy HH:mm')
 * @returns {string} Formatted datetime string
 */
export const formatDateTime = (date, formatStr = "dd/MM/yyyy HH:mm") => {
  if (!date) return "--";
  try {
    const dateObj = typeof date === "string" ? parseISO(date) : date;
    return format(dateObj, formatStr, { locale: vi });
  } catch (error) {
    console.error("Error formatting datetime:", error);
    return "--";
  }
};

/**
 * Calculate duration between two dates
 * @param {string|Date} startDate - Start date
 * @param {string|Date} endDate - End date (default: now)
 * @returns {string} Duration string (e.g., "2h 30m")
 */
export const calculateDuration = (startDate, endDate) => {
  if (!startDate) return "--";

  try {
    const start =
      typeof startDate === "string" ? parseISO(startDate) : startDate;
    const end = endDate
      ? typeof endDate === "string"
        ? parseISO(endDate)
        : endDate
      : new Date();

    const totalMinutes = differenceInMinutes(end, start);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0 && minutes === 0) {
      // Dưới 1 phút → hiện giây
      const seconds = Math.floor((end - start) / 1000);
      return `${seconds}s`;
    }

    if (hours === 0) {
      return `${minutes}m`;
    }

    return `${hours}h ${minutes}m`;
  } catch (error) {
    console.error("Error calculating duration:", error);
    return "--";
  }
};

/**
 * Calculate parking fee based on vehicle type and duration
 * @param {string} vehicleType - Vehicle type (car, motorbike, bicycle)
 * @param {string|Date} timeIn - Check-in time
 * @param {string|Date} timeOut - Check-out time (default: now)
 * @returns {number} Calculated fee in VND
 */
export const calculateParkingFee = (vehicleType, timeIn, timeOut) => {
  if (!vehicleType || !timeIn) return 0;

  try {
    const start = typeof timeIn === "string" ? parseISO(timeIn) : timeIn;
    const end = timeOut
      ? typeof timeOut === "string"
        ? parseISO(timeOut)
        : timeOut
      : new Date();

    // Get pricing for vehicle type (matches backend pricing)
    const pricing = PRICING[vehicleType] || PRICING.car;

    // Calculate duration in minutes
    const durationInMinutes = differenceInMinutes(end, start);

    // Under 15 minutes: minimum fee 2000đ
    if (durationInMinutes <= 15) return 2000;

    // Under 60 minutes: first hour price
    if (durationInMinutes <= 60) return pricing.first_hour;

    // Over 60 minutes: first hour + per 30-min blocks
    const blocks = Math.ceil((durationInMinutes - 60) / 30);
    return pricing.first_hour + blocks * pricing.per_30min;
  } catch (error) {
    console.error("Error calculating parking fee:", error);
    return 0;
  }
};

/**
 * Get vehicle type display name
 * @param {string} vehicleType - Vehicle type
 * @returns {string} Display name
 */
export const getVehicleTypeDisplay = (vehicleType) => {
  const label = VEHICLE_TYPE_LABELS[vehicleType] || vehicleType;
  return label;
};

/**
 * Format plate number to standard format
 * @param {string} plateNumber - Plate number to format
 * @returns {string} Formatted plate number
 */
export const formatPlateNumber = (plateNumber) => {
  if (!plateNumber) return "";
  return plateNumber.toUpperCase().replace(/\s+/g, "");
};

/**
 * Format phone number to Vietnamese format
 * @param {string} phoneNumber - Phone number to format
 * @returns {string} Formatted phone number
 */
export const formatPhoneNumber = (phoneNumber) => {
  if (!phoneNumber) return "";

  // Remove all non-digit characters
  const cleaned = phoneNumber.replace(/\D/g, "");

  // Format as Vietnamese phone number
  if (cleaned.startsWith("84")) {
    // +84 format
    return `+84 ${cleaned.slice(2, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8)}`;
  } else if (cleaned.startsWith("0")) {
    // 0 format
    return `${cleaned.slice(0, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7)}`;
  }

  return phoneNumber;
};

/**
 * Get relative time from now
 * @param {string|Date} date - Date to compare
 * @returns {string} Relative time string (e.g., "2 giờ trước")
 */
export const getRelativeTime = (date) => {
  if (!date) return "--";

  try {
    const dateObj = typeof date === "string" ? parseISO(date) : date;
    const now = new Date();
    const diffInMinutes = differenceInMinutes(now, dateObj);

    if (diffInMinutes < 1) {
      return "Vừa xong";
    } else if (diffInMinutes < 60) {
      return `${diffInMinutes} phút trước`;
    } else if (diffInMinutes < 1440) {
      const hours = Math.floor(diffInMinutes / 60);
      return `${hours} giờ trước`;
    } else {
      const days = Math.floor(diffInMinutes / 1440);
      return `${days} ngày trước`;
    }
  } catch (error) {
    console.error("Error calculating relative time:", error);
    return "--";
  }
};

/**
 * Format file size
 * @param {number} bytes - File size in bytes
 * @returns {string} Formatted file size
 */
export const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
};

/**
 * Truncate text to specified length
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
export const truncateText = (text, maxLength = 50) => {
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
};

/**
 * Format percentage
 * @param {number} value - Value to format
 * @param {number} decimals - Number of decimal places
 * @returns {string} Formatted percentage
 */
export const formatPercentage = (value, decimals = 0) => {
  if (typeof value !== "number") return "0%";
  return `${value.toFixed(decimals)}%`;
};

/**
 * Format number with thousands separator
 * @param {number} number - Number to format
 * @returns {string} Formatted number
 */
export const formatNumber = (number) => {
  if (typeof number !== "number") return "0";
  return new Intl.NumberFormat("vi-VN").format(number);
};

/**
 * Get day of week in Vietnamese
 * @param {string|Date} date - Date
 * @returns {string} Day of week
 */
export const getDayOfWeek = (date) => {
  if (!date) return "--";

  try {
    const dateObj = typeof date === "string" ? parseISO(date) : date;
    return format(dateObj, "EEEE", { locale: vi });
  } catch (error) {
    console.error("Error getting day of week:", error);
    return "--";
  }
};

export default {
  formatCurrency,
  formatDate,
  formatTime,
  formatDateTime,
  calculateDuration,
  calculateParkingFee,
  getVehicleTypeDisplay,
  formatPlateNumber,
  formatPhoneNumber,
  getRelativeTime,
  formatFileSize,
  truncateText,
  formatPercentage,
  formatNumber,
  getDayOfWeek,
};
