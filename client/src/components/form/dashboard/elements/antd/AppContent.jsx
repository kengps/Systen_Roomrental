import React from "react";
import { Layout, Breadcrumb } from 'antd';
import { Link, useLocation, Outlet } from "react-router-dom";
import { HomeOutlined } from '@ant-design/icons';
import { getBreadcrumbTitle } from '../../../../../utilities/breadcrumbMap';
import persistMiddleware from '../../../../../service/zustand/middleware/persistMiddleware';

const { Content } = Layout;

function AppContent({ colorBg, borderLG }) {
  const location = useLocation();
  const { user } = persistMiddleware();
  // หน้าแรกตาม role: ผู้เช่าไป /member/homepage (เดิมลิงก์ไป /admin/dashboard ทุกคน)
  const homePath = user?.userPayLoad?.user?.role === 'User' ? '/member/homepage' : '/admin/dashboard';

  const getBreadcrumbItems = () => {
    const { pathname } = location;
    const segments = pathname.split('/').filter(Boolean);


    let url = '';
    const items = [];

    // ✅ เพิ่มหน้าแรกเป็นไอคอน
    items.push({
      title: (
        <Link to={homePath}>
          <HomeOutlined />
        </Link>
      ),
    });

    segments.forEach((segment, i) => {
      url += `/${segment}`;
      const isLast = i === segments.length - 1;

      const title = getBreadcrumbTitle(segment);

      if (isLast) {
        // ตัวสุดท้าย: หน้าปัจจุบัน
        items.push({ title: <span style={{ fontWeight: 'bold' }}>{title}</span> });
      } else if (i === 0) {
        // ✅ อันแรกหลังบ้าน: static (ไม่เป็นลิงก์)
        items.push({
          title: <span>{title}</span>,
        });
      } else {
        // อื่น ๆ ระหว่างกลาง: ทำเป็นลิงก์ได้ตามปกติ
        items.push({
          title: <Link to={url}>{title}</Link>,
        });
      }
    });


    return items;
  };

  return (
    <Content style={{ padding: '0 28px', margin: '20px 0 10px 0' }}>
      <Breadcrumb items={getBreadcrumbItems()} />
      <div
        style={{
          padding: 24,
          minHeight: "90%",
          background: colorBg,
          borderRadius: borderLG,
        }}
      >
        <Outlet />
      </div>
    </Content>
  );
}

export default AppContent;
