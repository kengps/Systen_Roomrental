import React, { useState } from "react";
import { Form, Input, Select, Checkbox, Button, Card, Row, Col, Typography, Space, Divider } from "antd";
import { UserOutlined, LockOutlined, TeamOutlined } from "@ant-design/icons";
import { toast } from "react-toastify";
import PageHeader from "../../../components/common/PageHeader";
import RegisterForm from "./components/RegisterForm";
import { createUser as createManagedUser } from "../../../service/api/users";
import persistMiddleware from "../../../service/zustand/middleware/persistMiddleware";

const { Title, Text } = Typography;
const { Option } = Select;

const ROLE_LEVELS = { Developer: 4, Owner: 3, Admin: 2, User: 1 };
const ALL_ROLES = ['Developer', 'Owner', 'Admin', 'User'];

export default function AddUserPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [permissions, setPermissions] = useState({
    selectAll: false,
    create: false,
    read: false,
    update: false,
  });

  const { user, currentApartmentId } = persistMiddleware();
  const currentRole = String(user?.userPayLoad?.user?.role || '').trim();
  const currentLevel = ROLE_LEVELS[currentRole] || 0;
  const roleOptions = ALL_ROLES.filter((r) => ROLE_LEVELS[r] < currentLevel);

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const data = {
        username: values.username,
        password: values.password,
        confirmPassword: values.confirmPassword,
        role: values.role,
        enabled: true,
        apartmentId: currentApartmentId || undefined,
      };

      const res = await createManagedUser(data);




      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      toast.success("สร้างผู้ใช้สำเร็จ");
      form.resetFields();
      setPermissions({
        selectAll: false,
        create: false,
        read: false,
        update: false,
      });
    } catch (error) {
      // toast.error("เกิดข้อผิดพลาดในการสร้างผู้ใช้");
      toast.error(error?.response?.data?.message || "เกิดข้อผิดพลาด");
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAllChange = (checked) => {
    setPermissions({
      selectAll: checked,
      create: checked,
      read: checked,
      update: checked,
    });
  };

  const handlePermissionChange = (permission, checked) => {
    const newPermissions = {
      ...permissions,
      [permission]: checked,
    };

    // ตรวจสอบว่าทุก permission ถูกเลือกหรือไม่
    const allChecked = newPermissions.create && newPermissions.read && newPermissions.update;
    newPermissions.selectAll = allChecked;

    setPermissions(newPermissions);
  };

  return (

    <RegisterForm
      form={form}
      handleSubmit={handleSubmit}
      handleSelectAllChange={handleSelectAllChange}
      handlePermissionChange={handlePermissionChange}
      permissions={permissions}
      loading={loading}
      roleOptions={roleOptions}
    />

  );
}
