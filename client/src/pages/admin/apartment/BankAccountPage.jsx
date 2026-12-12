import {
    ApiOutlined,
    BankOutlined,
    CheckCircleOutlined,
    CheckOutlined,
    CopyOutlined,
    CreditCardOutlined,
    DeleteOutlined,
    EditOutlined,
    PlusOutlined,
    SafetyCertificateOutlined,
    SearchOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
    Avatar,
    Button,
    ConfigProvider,
    Input,
    message,
    Modal,
    Popconfirm,
    Skeleton,
    Tag,
    Tooltip,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';

import allThaiBanks from '../../../../bank.json';
import {
    createBankAccount,
    deleteBankAccount,
    listBankAccount,
    updateBankAccount,
} from '../../../service/api/apartment';
import persistMiddleware from '../../../service/zustand/middleware/persistMiddleware';
import ManageBanksPage from './ManageBanksPage';

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: '#4F46E5',
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 40,
    },
};

const banksMap = new Map(allThaiBanks.map((bank) => [bank.key, bank]));

const formatAccountNumber = (num) => {
    const digits = String(num || '').replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 12) {
        return `${digits.slice(0, 3)}-${digits.slice(3, 4)}-${digits.slice(4, 9)}-${digits.slice(9)}`;
    }
    return digits || '-';
};

const BankAccountForm = () => {
    const [userBanks, setUserBanks] = useState([]);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [editingBank, setEditingBank] = useState(null);
    const [copiedId, setCopiedId] = useState(null);
    const [searchText, setSearchText] = useState('');

    const { user, currentApartmentId } = persistMiddleware();
    const accId = user?.userPayLoad?.user?.id;

    const { data, isLoading, refetch } = useQuery({
        queryKey: ['listBankAccount', accId, currentApartmentId],
        queryFn: () => listBankAccount(accId, currentApartmentId),
        enabled: !!accId,
    });

    useEffect(() => {
        setUserBanks(Array.isArray(data?.result?.banks) ? data.result.banks : []);
    }, [data]);

    const handleShowAddModal = () => {
        setEditingBank(null);
        setIsModalVisible(true);
    };

    const handleShowEditModal = (bank) => {
        const formValues = {
            bank: bank.bankKey,
            accountNumber: bank.accountNumber != null ? String(bank.accountNumber) : '',
            accountName: bank.accountName || '',
            API_KEY: '',
            BRANCH_ID: bank.BRANCH_ID != null ? String(bank.BRANCH_ID) : '',
        };
        setEditingBank({ ...bank, formValues });
        setIsModalVisible(true);
    };

    const handleCancelModal = () => {
        setIsModalVisible(false);
        setEditingBank(null);
    };

    const errText = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

    const handleSaveBank = async (values) => {
        const payload = {
            bankKey: values.bank,
            accountNumber: String(values.accountNumber || '').replace(/\D/g, ''),
            accountName: String(values.accountName || '').trim(),
            API_KEY: values.API_KEY ?? '',
            BRANCH_ID: values.BRANCH_ID ?? '',
        };
        try {
            if (editingBank) {
                await updateBankAccount(editingBank._id, payload);
                message.success('บันทึกการเปลี่ยนแปลงแล้ว');
            } else {
                await createBankAccount({
                    ...payload,
                    accountId: accId,
                    apartmentId: currentApartmentId,
                });
                message.success('เพิ่มบัญชีแล้ว');
            }
            handleCancelModal();
            await refetch();
        } catch (e) {
            message.error(errText(e, 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'));
        }
    };

    const handleDeleteBank = async (id) => {
        try {
            await deleteBankAccount(id);
            message.success('ลบบัญชีแล้ว');
            setUserBanks((list) => (list || []).filter((b) => b._id !== id));
            await refetch();
        } catch (e) {
            message.error(errText(e, 'ลบไม่สำเร็จ'));
        }
    };

    const handleCopy = (accountNumber, id) => {
        navigator.clipboard
            .writeText(String(accountNumber || ''))
            .then(() => {
                message.success('คัดลอกเลขบัญชีแล้ว');
                setCopiedId(id);
                setTimeout(() => {
                    setCopiedId(null);
                }, 2000);
            })
            .catch(() => {
                message.error('ไม่สามารถคัดลอกได้');
            });
    };

    const bankList = userBanks || [];

    const stats = useMemo(() => {
        const total = bankList.length;
        const apiConnected = bankList.filter((b) => !!b.API_KEY).length;
        return { total, apiConnected };
    }, [bankList]);

    const filteredBanks = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        if (!q) return bankList;
        return bankList.filter((item) => {
            const bankInfo = banksMap.get(item.bankKey);
            const bankName = (bankInfo?.thai_name || item.bankKey || '').toLowerCase();
            const accName = (item.accountName || '').toLowerCase();
            const accNum = String(item.accountNumber || '');
            return bankName.includes(q) || accName.includes(q) || accNum.includes(q);
        });
    }, [bankList, searchText]);

    const isEditing = !!editingBank;

    return (
        <ConfigProvider theme={theme}>
            <div
                style={{ fontFamily: FONT }}
                className="min-h-screen w-full overflow-x-hidden bg-[#F4F5F9] px-3 pt-3 pb-24 text-[#0F172A] sm:px-6 sm:pt-6 sm:pb-14 lg:px-8 lg:pt-8"
            >
                <div className="flex w-full flex-col gap-3.5 sm:gap-5">
                    {/* Hero Banner */}
                    <header className="flex flex-col gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#192440] p-4 shadow-[0_10px_25px_-10px_rgba(15,23,42,0.25)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:rounded-[20px] sm:px-7 sm:py-6">
                        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                            <div
                                aria-hidden="true"
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-300/25 bg-indigo-300/15 text-xl text-[#A5B4FC] sm:h-[52px] sm:w-[52px] sm:rounded-[14px] sm:text-2xl"
                            >
                                <BankOutlined />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h1 className="m-0 text-lg font-bold leading-snug text-white sm:text-2xl">
                                    บัญชีธนาคาร
                                </h1>
                                <p className="mt-0.5 mb-0 text-[13px] leading-snug text-[#A5B0C6] sm:mt-1 sm:text-sm">
                                    จัดการบัญชีธนาคารสำหรับรับชำระเงินค่าเช่าและค่าบริการ
                                </p>
                            </div>
                        </div>

                        <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={handleShowAddModal}
                            className="!h-10 !w-full !shrink-0 !rounded-xl !border-none !bg-[#4F46E5] !px-5 !text-sm !font-semibold !text-white !shadow-[0_4px_12px_rgba(79,70,229,0.3)] hover:!bg-[#4338CA] sm:!h-11 sm:!w-auto"
                        >
                            เพิ่มบัญชีใหม่
                        </Button>
                    </header>

                    {/* Summary Cards */}
                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-[11px] font-medium text-[#5B6478] sm:text-[13px]">
                                    บัญชีทั้งหมด
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#0F172A] sm:text-[26px]">
                                    {stats.total}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-base text-[#4F46E5] sm:h-11 sm:w-11 sm:text-xl">
                                <CreditCardOutlined />
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E6E8F0] bg-white px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
                            <div className="min-w-0">
                                <div className="truncate text-[11px] font-medium text-[#5B6478] sm:text-[13px]">
                                    ตรวจสลิป (API)
                                </div>
                                <div className="mt-0.5 text-xl font-bold leading-tight text-[#166534] sm:text-[26px]">
                                    {stats.apiConnected}
                                </div>
                            </div>
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-base text-[#166534] sm:h-11 sm:w-11 sm:text-xl">
                                <SafetyCertificateOutlined />
                            </div>
                        </div>
                    </div>

                    {/* Main Bank List Section */}
                    {/* Main Bank List Section */}
                    <section className="rounded-2xl border border-[#E6E8F0] bg-white p-3.5 sm:rounded-[20px] sm:p-6">
                        <div className="mb-3.5 flex flex-col gap-2.5 sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                                <div
                                    aria-hidden="true"
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF0FF] text-base text-[#4F46E5] sm:h-[38px] sm:w-[38px] sm:rounded-[10px] sm:text-lg"
                                >
                                    <BankOutlined />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="m-0 truncate text-[15px] font-bold text-[#0F172A] sm:text-[17px]">
                                            รายการบัญชีรับชำระเงิน
                                        </h2>
                                        <span className="shrink-0 rounded-full bg-[#F4F5F9] px-2 py-0.5 text-[11px] font-medium text-[#5B6478] sm:hidden">
                        {filteredBanks.length}/{bankList.length}
                    </span>
                                    </div>
                                    <span className="hidden text-xs text-[#5B6478] sm:block">
                    แสดง {filteredBanks.length} จากทั้งหมด {bankList.length} บัญชี
                </span>
                                </div>
                            </div>

                            {bankList.length > 0 && (
                                <Input
                                    allowClear
                                    className="!w-full sm:!w-64 lg:!w-80"
                                    prefix={<SearchOutlined className="text-[#5B6478]" />}
                                    placeholder="ค้นหาธนาคาร, ชื่อบัญชี, เลขบัญชี..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />
                            )}
                        </div>

                        {isLoading ? (
                            <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:gap-3.5">
                                {[1, 2].map((n) => (
                                    <div
                                        key={n}
                                        className="rounded-2xl border border-[#E6E8F0] bg-[#F7F8FC] p-3.5 sm:p-4"
                                    >
                                        <Skeleton
                                            active
                                            avatar={{ size: 'large', shape: 'square' }}
                                            paragraph={{ rows: 1 }}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : bankList.length === 0 ? (
                            <div className="px-4 py-10 text-center sm:py-12">
                                <div
                                    aria-hidden="true"
                                    className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF0FF] text-2xl text-[#4F46E5] sm:h-16 sm:w-16 sm:rounded-[18px] sm:text-[28px]"
                                >
                                    <BankOutlined />
                                </div>
                                <h3 className="m-0 mb-1 text-[15px] font-bold text-[#0F172A] sm:text-base">
                                    ยังไม่มีบัญชีธนาคาร
                                </h3>
                                <p className="m-0 mb-4 text-[13px] text-[#5B6478] sm:text-sm">
                                    เพิ่มบัญชีธนาคารเพื่อให้ผู้เช่าสามารถโอนชำระค่าเช่าและแนบสลิปได้
                                </p>
                                <Button
                                    type="primary"
                                    icon={<PlusOutlined />}
                                    onClick={handleShowAddModal}
                                    className="!h-10 !rounded-xl !border-none !bg-[#4F46E5] !px-5 !text-sm !font-semibold !text-white !shadow-[0_4px_12px_rgba(79,70,229,0.28)] hover:!bg-[#4338CA] sm:!h-11"
                                >
                                    เพิ่มบัญชีธนาคารแรก
                                </Button>
                            </div>
                        ) : filteredBanks.length === 0 ? (
                            <div className="px-4 py-10 text-center sm:py-12">
                                <p className="mb-3 text-[13px] text-[#5B6478] sm:text-sm">
                                    ไม่พบบัญชีธนาคารที่ตรงกับคำค้นหา "{searchText}"
                                </p>
                                <Button onClick={() => setSearchText('')}>ล้างคำค้นหา</Button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:gap-3.5">
                                {filteredBanks.map((item, index) => {
                                    const bankInfo = banksMap.get(item.bankKey);
                                    const rowId = item._id ?? item.id ?? index;
                                    const isCopied = copiedId === rowId;
                                    const bankName = bankInfo?.thai_name ?? item.bankKey;
                                    const accentColor = bankInfo?.color || '#4F46E5';

                                    return (
                                        <div
                                            key={rowId}
                                            className="relative flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-2xl border border-[#E6E8F0] bg-[#F8F9FC] p-3 pl-4 transition-all duration-150 hover:border-[#C7CCF5] hover:bg-white hover:shadow-[0_8px_20px_-8px_rgba(15,23,42,0.08)] sm:flex-row sm:items-center sm:gap-4 sm:p-4 sm:pl-5"
                                        >
                                            {/* Left Accent Bar */}
                                            <span
                                                className="absolute inset-y-0 left-0 w-1.5"
                                                style={{ background: accentColor }}
                                            />

                                            {/* Bank Info */}
                                            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center sm:gap-3">
                                                <Avatar
                                                    shape="square"
                                                    className="!mt-0.5 !h-10 !w-10 !shrink-0 !rounded-xl !border !border-[#E6E8F0] !bg-white !shadow-[0_2px_6px_rgba(15,23,42,0.05)] sm:!mt-0 sm:!h-12 sm:!w-12"
                                                    src={
                                                        bankInfo
                                                            ? `/icons/banks/${bankInfo.key.toUpperCase()}.png`
                                                            : undefined
                                                    }
                                                    icon={<BankOutlined style={{ color: accentColor }} />}
                                                />

                                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[15px] font-bold leading-snug text-[#0F172A] sm:text-base">
                                        {bankName}
                                    </span>
                                                        {item.API_KEY && (
                                                            <Tag
                                                                icon={<CheckCircleOutlined />}
                                                                className="!m-0 !rounded-full !border-none !bg-[#DCFCE7] !px-2 !py-0 !text-[11px] !font-semibold !text-[#166534]"
                                                            >
                                                                เชื่อมต่อ API แล้ว
                                                            </Tag>
                                                        )}
                                                        {item.BRANCH_ID && (
                                                            <Tag
                                                                icon={<ApiOutlined />}
                                                                className="!m-0 !rounded-full !border !border-[#E6E8F0] !bg-white !px-2 !py-0 !text-[11px] !text-[#5B6478]"
                                                            >
                                                                สาขา: {item.BRANCH_ID}
                                                            </Tag>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col gap-1">
                                                        <div>
                                        <span className="inline-block whitespace-nowrap rounded-lg border border-[#C7CCF5] bg-[#EEF0FF] px-2.5 py-0.5 text-[13px] font-bold tracking-[0.4px] text-[#4338CA] tabular-nums sm:text-sm">
                                            {formatAccountNumber(item.accountNumber)}
                                        </span>
                                                        </div>
                                                        <span className="break-words text-[13px] font-medium leading-snug text-[#5B6478] sm:text-sm">
                                        {item.accountName}
                                    </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="flex w-full shrink-0 items-center gap-1.5 border-t border-[#E6E8F0]/90 pt-2 sm:w-auto sm:justify-end sm:gap-2 sm:border-t-0 sm:pt-0">
                                                <Tooltip title={isCopied ? 'คัดลอกแล้ว' : 'คัดลอกเลขบัญชี'}>
                                                    <Button
                                                        size="middle"
                                                        icon={isCopied ? <CheckOutlined /> : <CopyOutlined />}
                                                        aria-label={`คัดลอกเลขบัญชี ${bankName}`}
                                                        onClick={() => handleCopy(item.accountNumber, rowId)}
                                                        className={`!h-8.5 !flex-1 !rounded-lg !px-2.5 !text-xs !font-semibold sm:!h-9 sm:!flex-initial sm:!px-3 sm:!text-[13px] ${
                                                            isCopied
                                                                ? '!border-[#86EFAC] !bg-[#DCFCE7] !text-[#166534]'
                                                                : '!border-[#E2E6F0] !bg-white !text-[#0F172A] hover:!border-[#C7CCF5] hover:!bg-[#EEF0FF] hover:!text-[#4F46E5]'
                                                        }`}
                                                    >
                                                        <span>{isCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                                                    </Button>
                                                </Tooltip>

                                                <Button
                                                    size="middle"
                                                    icon={<EditOutlined />}
                                                    aria-label={`แก้ไขบัญชี ${bankName}`}
                                                    onClick={() => handleShowEditModal(item)}
                                                    className="!h-8.5 !shrink-0 !rounded-lg !border-[#C7CCF5] !bg-[#EEF0FF] !px-2.5 !text-xs !font-semibold !text-[#3730A3] hover:!border-[#C7CCF5] hover:!bg-[#E0E4FF] hover:!text-[#3730A3] sm:!h-9 sm:!px-3 sm:!text-[13px]"
                                                >
                                                    <span>แก้ไข</span>
                                                </Button>

                                                <Popconfirm
                                                    title="ยืนยันการลบบัญชี?"
                                                    description={`ต้องการลบบัญชี ${bankName} (${item.accountNumber}) ใช่หรือไม่`}
                                                    onConfirm={() => handleDeleteBank(item._id)}
                                                    okText="ยืนยัน"
                                                    cancelText="ยกเลิก"
                                                    placement="topRight"
                                                >
                                                    <Button
                                                        size="middle"
                                                        icon={<DeleteOutlined />}
                                                        aria-label={`ลบบัญชี ${bankName}`}
                                                        className="!h-8.5 !shrink-0 !rounded-lg !border-[#FECACA] !bg-[#FEF2F2] !px-2.5 !text-xs !font-semibold !text-[#DC2626] hover:!border-[#FCA5A5] hover:!bg-[#FEE2E2] hover:!text-[#B91C1C] sm:!h-9 sm:!px-3 sm:!text-[13px]"
                                                    >
                                                        <span>ลบ</span>
                                                    </Button>
                                                </Popconfirm>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>

                <Modal
                    title={
                        <div
                            style={{ fontFamily: FONT }}
                            className="text-base font-bold text-[#0F172A] sm:text-lg"
                        >
                            {isEditing ? 'แก้ไขบัญชีธนาคาร' : 'เพิ่มบัญชีธนาคารใหม่'}
                        </div>
                    }
                    open={isModalVisible}
                    onCancel={handleCancelModal}
                    footer={null}
                    destroyOnHidden
                    centered
                    width="min(540px, calc(100vw - 24px))"
                    styles={{
                        content: {
                            borderRadius: 20,
                            padding: 'clamp(16px, 3vw, 24px)',
                        },
                    }}
                >
                    <ManageBanksPage
                        onFinish={handleSaveBank}
                        initialValues={editingBank?.formValues}
                        hasApiKey={!!editingBank?.API_KEY}
                    />
                </Modal>
            </div>
        </ConfigProvider>
    );
};

export default BankAccountForm;