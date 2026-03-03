import React from "react";

/**
 * AI Badge Component
 * Hiển thị badge "AI" cho xe được thêm từ AI camera
 */
const AIBadge = ({
  source = "manual",
  cameraId = null,
  size = "sm",
  showIcon = true,
}) => {
  const isAI = source === "ai_camera" || cameraId;

  if (!isAI) return null;

  const sizeClasses = {
    xs: "text-[10px] px-1.5 py-0.5",
    sm: "text-xs px-2 py-0.5",
    md: "text-sm px-2.5 py-1",
  };

  const iconSizes = {
    xs: "w-2.5 h-2.5",
    sm: "w-3 h-3",
    md: "w-4 h-4",
  };

  return (
    <span
      className={`
        inline-flex items-center gap-1 
        ${sizeClasses[size] || sizeClasses.sm}
        rounded-md 
        bg-gradient-to-r from-purple-100 to-blue-100 
        text-purple-700 
        font-semibold
        border border-purple-200
        shadow-sm
      `}
      title={cameraId ? `Phát hiện từ ${cameraId}` : "Phát hiện từ AI Camera"}
    >
      <span>AI</span>
    </span>
  );
};

export default AIBadge;
