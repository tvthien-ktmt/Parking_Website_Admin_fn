import React, { useEffect, useState } from "react";

/**
 * Toast Notification Component
 * Hiển thị thông báo tự động biến mất
 */
const Toast = ({ message, type = "info", duration = 3000, onClose }) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLeaving(true);
      setTimeout(() => {
        setIsVisible(false);
        if (onClose) onClose();
      }, 300);
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  if (!isVisible) return null;

  const getIcon = () => {
    switch (type) {
      case "success":
        return <span className="text-green-500 text-lg">✓</span>;
      case "error":
        return <span className="text-red-500 text-lg">✕</span>;
      case "warning":
        return <span className="text-yellow-500 text-lg">⚠</span>;
      case "info":
      default:
        return <span className="text-blue-500 text-lg">ℹ</span>;
    }
  };

  const getColorClasses = () => {
    switch (type) {
      case "success":
        return "bg-green-50 border-green-200";
      case "error":
        return "bg-red-50 border-red-200";
      case "warning":
        return "bg-yellow-50 border-yellow-200";
      case "info":
      default:
        return "bg-blue-50 border-blue-200";
    }
  };

  return (
    <div
      className={`
        min-w-[300px] max-w-md rounded-lg border-2 shadow-lg p-4 
        flex items-start gap-3
        transition-all duration-300 transform
        ${getColorClasses()}
        ${isLeaving ? "translate-x-full opacity-0" : "translate-x-0 opacity-100"}
      `}
    >
      <div className="flex-shrink-0 mt-0.5">{getIcon()}</div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-900 break-words">
          {message}
        </p>
      </div>

      <button
        onClick={() => {
          setIsLeaving(true);
          setTimeout(() => {
            setIsVisible(false);
            if (onClose) onClose();
          }, 300);
        }}
        className="flex-shrink-0 text-slate-400 hover:text-slate-600 transition-colors"
      >
        <span className="text-base leading-none">×</span>
      </button>
    </div>
  );
};

/**
 * Toast Container
 * Chứa tất cả các toast notifications
 */
export const ToastContainer = ({ toasts, removeToast }) => {
  return (
    <div className="fixed top-4 right-4 z-[9999] space-y-2 pointer-events-none">
      <div className="space-y-2 pointer-events-auto">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            duration={toast.duration}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </div>
  );
};

export default Toast;
