import { Link } from "react-router-dom";

function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-12">
          <h1 className="text-6xl font-bold text-white mb-4">
            Hệ Thống Đỗ Xe Thông Minh
          </h1>
          <p className="text-xl text-white opacity-90">
            Đăng nhập quản trị viên để tiếp tục
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8">
          <Link
            to="/login"
            className="bg-white rounded-2xl shadow-2xl p-8 hover:shadow-3xl transform hover:scale-105 transition-all duration-300"
          >
            <div className="text-center">
              <div className="text-6xl mb-4 text-slate-300">—</div>
              <h2 className="text-3xl font-bold text-gray-800 mb-3">
                Quản Trị Viên
              </h2>
              <p className="text-gray-600 mb-6">
                Quản lý hệ thống, theo dõi bãi đỗ xe
              </p>
              <div className="space-y-2 text-left text-sm text-gray-700">
                <p>· Theo dõi xe đang đỗ</p>
                <p>· Quản lý thanh toán</p>
                <p>· Xem báo cáo thống kê</p>
                <p>· Quản lý công nợ</p>
              </div>
              <div className="mt-6 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-lg font-semibold">
                Đăng nhập Admin
              </div>
            </div>
          </Link>
        </div>

        <div className="text-center mt-12 text-white">
          <p className="text-lg opacity-90">
            © 2026 Smart Parking System. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Landing;
