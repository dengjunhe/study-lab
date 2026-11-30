import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // pdfjs 与 jszip 在运行时按路径解析资源，打进 bundle 会失败。
  serverExternalPackages: ['unpdf', 'mammoth'],
  // 演示录屏里不能出现 Next 调试指示器；编译与运行时报错仍会正常显示。
  devIndicators: false,
};

export default nextConfig;
