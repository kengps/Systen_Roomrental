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

/* ---------- Design tokens ---------- */
const C = {
    ink: '#0F172A',
    raised: '#1E2A4A',
    page: '#F4F5F9',
    card: '#FFFFFF',
    line: '#E6E8F0',
    muted: '#5B6478',
    sunken: '#F7F8FC',
    primary: '#4F46E5',
    primaryDeep: '#4338CA',
    primarySoft: '#EEF0FF',
    primarySoftLine: '#C7CCF5',
    primarySoftText: '#3730A3',
    okBg: '#DCFCE7',
    okFg: '#166534',
    dangerBg: '#FEF2F2',
    dangerLine: '#FECACA',
    dangerFg: '#DC2626',
    onDarkMuted: '#A5B0C6',
    onDarkIcon: '#A5B4FC',
};

const FONT = "'IBM Plex Sans Thai','Noto Sans Thai',system-ui,sans-serif";

const theme = {
    token: {
        colorPrimary: C.primary,
        borderRadius: 12,
        fontFamily: FONT,
        controlHeight: 42,
    },
};

const css = `
.bk-root {
    min-height: 100vh; width: 100%; box-sizing: border-box;
    padding: clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 56px; font-family: ${FONT}; color: ${C.ink}; background: ${C.page};
}
.bk-wrap { width: 100%; display: flex; flex-direction: column; gap: 20px; }

/* Hero Banner */
.bk-banner {
    background: linear-gradient(135deg, ${C.ink} 0%, #192440 100%);
    border-radius: 20px; padding: 24px 28px;
    display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
    box-shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.25);
}
.bk-banner-icon {
    width: 52px; height: 52px; border-radius: 14px;
    background: rgba(165, 180, 252, 0.14);
    border: 1px solid rgba(165, 180, 252, 0.24);
    color: ${C.onDarkIcon};
    display: flex; align-items: center; justify-content: center; font-size: 24px; flex-shrink: 0;
}
.bk-banner-text { flex: 1 1 240px; min-width: 0; }
.bk-banner h1 { margin: 0; font-size: 24px; font-weight: 700; color: #fff; line-height: 1.3; }
.bk-banner p { margin: 4px 0 0; font-size: 14px; color: ${C.onDarkMuted}; }

.bk-primary-btn.ant-btn {
    background: ${C.primary}; color: #fff; font-weight: 600; border: none;
    border-radius: 12px; height: 44px; padding: 0 22px;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
}
.bk-primary-btn.ant-btn:hover { background: ${C.primaryDeep} !important; color: #fff !important; }

/* KPI Summary Cards */
.bk-stats-grid {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px;
}
.bk-stat-card {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 16px;
    padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.bk-stat-label { font-size: 13px; color: ${C.muted}; font-weight: 500; margin-bottom: 4px; }
.bk-stat-value { font-size: 24px; font-weight: 700; color: ${C.ink}; line-height: 1.1; }
.bk-stat-icon {
    width: 44px; height: 44px; border-radius: 12px;
    display: flex; align-items: center; justify-content: center; font-size: 20px; flex: none;
}

/* Main Section */
.bk-section {
    background: ${C.card}; border: 1px solid ${C.line}; border-radius: 20px; padding: 24px;
}
.bk-section-head {
    display: flex; align-items: center; justify-content: space-between;
    flex-wrap: wrap; gap: 14px; margin-bottom: 18px;
}
.bk-section-title-wrap { display: flex; align-items: center; gap: 12px; }
.bk-section-icon {
    width: 38px; height: 38px; border-radius: 10px;
    background: ${C.primarySoft}; color: ${C.primary};
    display: flex; align-items: center; justify-content: center; font-size: 18px; flex: none;
}
.bk-section-title { margin: 0; font-size: 17px; font-weight: 700; color: ${C.ink}; }
.bk-section-sub { font-size: 12px; color: ${C.muted}; }
.bk-search { width: 280px; max-width: 100%; }

/* Bank Cards List */
.bk-list { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.bk-row {
    position: relative;
    display: flex; align-items: center; gap: 16px;
    background: ${C.sunken}; border: 1px solid ${C.line}; border-radius: 16px;
    padding: 16px 20px; overflow: hidden;
    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.bk-row:hover {
    background: ${C.card};
    border-color: ${C.primarySoftLine};
    box-shadow: 0 8px 20px -8px rgba(15, 23, 42, 0.1);
    transform: translateY(-1px);
}
.bk-accent {
    position: absolute; left: 0; top: 0; bottom: 0; width: 4px;
}
.bk-logo.ant-avatar {
    width: 48px !important; height: 48px !important; border-radius: 12px;
    background: ${C.card}; border: 1px solid ${C.line}; flex-shrink: 0;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
}
.bk-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.bk-top-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bk-bank { font-size: 16px; font-weight: 700; color: ${C.ink}; }
.bk-acc-line { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.bk-acc-num {
    font-size: 15px; font-weight: 700; color: ${C.primaryDeep};
    letter-spacing: 0.4px; font-variant-numeric: tabular-nums;
    background: ${C.primarySoft}; padding: 2px 10px; border-radius: 8px;
    border: 1px solid ${C.primarySoftLine};
    white-space: nowrap;
}
.bk-acc-name { font-size: 14px; color: ${C.muted}; font-weight: 500; word-break: break-word; }

/* Action Buttons */
.bk-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.bk-copy-btn.ant-btn {
    border-radius: 10px; font-weight: 600;
    background: ${C.card}; border-color: ${C.line}; color: ${C.ink};
}
.bk-copy-btn.ant-btn:hover {
    border-color: ${C.primarySoftLine} !important;
    color: ${C.primary} !important;
    background: ${C.primarySoft} !important;
}
.bk-copy-btn.copied.ant-btn {
    background: ${C.okBg} !important;
    border-color: #86EFAC !important;
    color: ${C.okFg} !important;
}
.bk-edit-btn.ant-btn {
    background: ${C.primarySoft}; border-color: ${C.primarySoftLine};
    color: ${C.primarySoftText}; font-weight: 600; border-radius: 10px;
}
.bk-edit-btn.ant-btn:hover {
    background: #E0E4FF !important; color: ${C.primarySoftText} !important;
    border-color: ${C.primarySoftLine} !important;
}
.bk-del-btn.ant-btn {
    background: ${C.dangerBg}; border-color: ${C.dangerLine};
    color: ${C.dangerFg}; font-weight: 600; border-radius: 10px;
}
.bk-del-btn.ant-btn:hover {
    background: #FEE2E2 !important; border-color: #FCA5A5 !important; color: #B91C1C !important;
}

/* Empty State */
.bk-empty { text-align: center; padding: 48px 16px; }
.bk-empty-icon {
    width: 64px; height: 64px; border-radius: 18px; margin: 0 auto 16px;
    background: ${C.primarySoft}; color: ${C.primary};
    display: flex; align-items: center; justify-content: center; font-size: 28px;
}
.bk-empty-title { margin: 0 0 6px; font-size: 16px; font-weight: 700; color: ${C.ink}; }
.bk-empty p { margin: 0 0 18px; font-size: 14px; color: ${C.muted}; }

.bk-modal-title { font-size: 18px; font-weight: 700; color: ${C.ink}; font-family: ${FONT}; }

.bk-root button:focus-visible, .bk-root .ant-btn:focus-visible {
    outline: 3px solid ${C.primarySoftLine}; outline-offset: 2px;
}

@media (max-width: 768px) {
    .bk-root { padding: 16px 12px 40px; }
    .bk-banner { padding: 20px; border-radius: 16px; }
    .bk-banner h1 { font-size: 20px; }
    .bk-banner .bk-primary-btn { width: 100%; }
    .bk-section { padding: 16px; border-radius: 16px; }
    .bk-list { grid-template-columns: 1fr; }
    .bk-row { flex-wrap: wrap; padding: 14px; gap: 12px; }
    .bk-actions { width: 100%; justify-content: flex-end; border-top: 1px solid ${C.line}; padding-top: 10px; }
    .bk-search { width: 100%; }
}
@media (max-width: 520px) {
    .bk-hide-xs { display: none; }
}
@media (max-width: 420px) {
    .bk-stats-grid { grid-template-columns: 1fr; }
}
`;

// ฟังก์ชันแปลงข้อมูลธนาคารให้หาได้ง่าย
const banksMap = new Map(allThaiBanks.map((bank) => [bank.key, bank]));

// จัดรูปแบบเลขบัญชี 10 หลักให้อ่านง่าย (XXX-X-XXXXX-X)
const formatAccountNumber = (num) => {
    const digits = String(num || '').replace(/\D/g, '');
    if (digits.length === 10) {
        return `${digits.slice(0, 3)}-${digits.slice(3, 4)}-${digits.slice(4, 9)}-${digits.slice(9)}`;
    }
    if (digits.length === 12) {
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
            <style>{css}</style>
            <div className="bk-root">
                <div className="bk-wrap">
                    {/* Hero Banner */}
                    <header className="bk-banner">
                        <div className="bk-banner-icon" aria-hidden="true">
                            <BankOutlined />
                        </div>
                        <div className="bk-banner-text">
                            <h1>บัญชีธนาคาร</h1>
                            <p>จัดการบัญชีธนาคารสำหรับรับชำระเงินค่าเช่าและค่าบริการ</p>
                        </div>
                        <Button
                            type="primary"
                            className="bk-primary-btn"
                            icon={<PlusOutlined />}
                            onClick={handleShowAddModal}
                        >
                            เพิ่มบัญชีใหม่
                        </Button>
                    </header>

                    {/* Summary Cards */}
                    <div className="bk-stats-grid">
                        <div className="bk-stat-card">
                            <div>
                                <div className="bk-stat-label">บัญชีธนาคารทั้งหมด</div>
                                <div className="bk-stat-value">{stats.total}</div>
                            </div>
                            <div
                                className="bk-stat-icon"
                                style={{ background: C.primarySoft, color: C.primary }}
                            >
                                <CreditCardOutlined />
                            </div>
                        </div>
                        <div className="bk-stat-card">
                            <div>
                                <div className="bk-stat-label">เชื่อมต่อระบบตรวจสลิป (API)</div>
                                <div className="bk-stat-value" style={{ color: C.okFg }}>
                                    {stats.apiConnected}
                                </div>
                            </div>
                            <div
                                className="bk-stat-icon"
                                style={{ background: C.okBg, color: C.okFg }}
                            >
                                <SafetyCertificateOutlined />
                            </div>
                        </div>
                    </div>

                    {/* Main Bank List Section */}
                    <section className="bk-section">
                        <div className="bk-section-head">
                            <div className="bk-section-title-wrap">
                                <div className="bk-section-icon" aria-hidden="true">
                                    <BankOutlined />
                                </div>
                                <div>
                                    <h2 className="bk-section-title">รายการบัญชีรับชำระเงิน</h2>
                                    <span className="bk-section-sub">
                                        แสดง {filteredBanks.length} จากทั้งหมด {bankList.length} บัญชี
                                    </span>
                                </div>
                            </div>

                            {bankList.length > 0 && (
                                <Input
                                    allowClear
                                    className="bk-search"
                                    prefix={<SearchOutlined style={{ color: C.muted }} />}
                                    placeholder="ค้นหาธนาคาร, ชื่อบัญชี, เลขบัญชี..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />
                            )}
                        </div>

                        {isLoading ? (
                            <div className="bk-list">
                                {[1, 2].map((n) => (
                                    <div className="bk-row" key={n}>
                                        <Skeleton active avatar={{ size: 'large', shape: 'square' }} paragraph={{ rows: 1 }} />
                                    </div>
                                ))}
                            </div>
                        ) : bankList.length === 0 ? (
                            <div className="bk-empty">
                                <div className="bk-empty-icon" aria-hidden="true">
                                    <BankOutlined />
                                </div>
                                <h3 className="bk-empty-title">ยังไม่มีบัญชีธนาคาร</h3>
                                <p>เพิ่มบัญชีธนาคารเพื่อให้ผู้เช่าสามารถโอนชำระค่าเช่าและแนบสลิปได้</p>
                                <Button
                                    type="primary"
                                    className="bk-primary-btn"
                                    icon={<PlusOutlined />}
                                    onClick={handleShowAddModal}
                                >
                                    เพิ่มบัญชีธนาคารแรก
                                </Button>
                            </div>
                        ) : filteredBanks.length === 0 ? (
                            <div className="bk-empty">
                                <p style={{ marginBottom: 12 }}>ไม่พบบัญชีธนาคารที่ตรงกับคำค้นหา "{searchText}"</p>
                                <Button onClick={() => setSearchText('')}>ล้างคำค้นหา</Button>
                            </div>
                        ) : (
                            <div className="bk-list">
                                {filteredBanks.map((item, index) => {
                                    const bankInfo = banksMap.get(item.bankKey);
                                    const rowId = item._id ?? item.id ?? index;
                                    const isCopied = copiedId === rowId;
                                    const bankName = bankInfo?.thai_name ?? item.bankKey;
                                    const accentColor = bankInfo?.color || C.primary;

                                    return (
                                        <div className="bk-row" key={rowId}>
                                            <span
                                                className="bk-accent"
                                                style={{ background: accentColor }}
                                            />
                                            <Avatar
                                                className="bk-logo"
                                                shape="square"
                                                src={
                                                    bankInfo
                                                        ? `/icons/banks/${bankInfo.key.toUpperCase()}.png`
                                                        : undefined
                                                }
                                                icon={<BankOutlined style={{ color: accentColor }} />}
                                            />
                                            <div className="bk-info">
                                                <div className="bk-top-line">
                                                    <span className="bk-bank">{bankName}</span>
                                                    {item.API_KEY && (
                                                        <Tag
                                                            icon={<CheckCircleOutlined />}
                                                            style={{
                                                                background: C.okBg,
                                                                color: C.okFg,
                                                                border: 'none',
                                                                borderRadius: 999,
                                                                fontWeight: 600,
                                                                margin: 0,
                                                            }}
                                                        >
                                                            เชื่อมต่อ API แล้ว
                                                        </Tag>
                                                    )}
                                                    {item.BRANCH_ID && (
                                                        <Tag
                                                            icon={<ApiOutlined />}
                                                            style={{
                                                                background: C.card,
                                                                color: C.muted,
                                                                border: `1px solid ${C.line}`,
                                                                borderRadius: 999,
                                                                margin: 0,
                                                            }}
                                                        >
                                                            สาขา: {item.BRANCH_ID}
                                                        </Tag>
                                                    )}
                                                </div>

                                                <div className="bk-acc-line">
                                                    <span className="bk-acc-num">
                                                        {formatAccountNumber(item.accountNumber)}
                                                    </span>
                                                    <span className="bk-acc-name">
                                                        {item.accountName}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="bk-actions">
                                                <Tooltip title={isCopied ? 'คัดลอกแล้ว' : 'คัดลอกเลขบัญชี'}>
                                                    <Button
                                                        size="middle"
                                                        className={`bk-copy-btn${isCopied ? ' copied' : ''}`}
                                                        icon={isCopied ? <CheckOutlined /> : <CopyOutlined />}
                                                        aria-label={`คัดลอกเลขบัญชี ${bankName}`}
                                                        onClick={() =>
                                                            handleCopy(item.accountNumber, rowId)
                                                        }
                                                    >
                                                        <span className="bk-hide-xs">
                                                            {isCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}
                                                        </span>
                                                    </Button>
                                                </Tooltip>

                                                <Button
                                                    size="middle"
                                                    className="bk-edit-btn"
                                                    icon={<EditOutlined />}
                                                    aria-label={`แก้ไขบัญชี ${bankName}`}
                                                    onClick={() => handleShowEditModal(item)}
                                                >
                                                    <span className="bk-hide-xs">แก้ไข</span>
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
                                                        className="bk-del-btn"
                                                        icon={<DeleteOutlined />}
                                                        aria-label={`ลบบัญชี ${bankName}`}
                                                    >
                                                        <span className="bk-hide-xs">ลบ</span>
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
                        <div className="bk-modal-title">
                            {isEditing ? 'แก้ไขบัญชีธนาคาร' : 'เพิ่มบัญชีธนาคารใหม่'}
                        </div>
                    }
                    open={isModalVisible}
                    onCancel={handleCancelModal}
                    footer={null}
                    destroyOnHidden
                    centered
                    width={540}
                    styles={{ content: { borderRadius: 20, padding: 24 } }}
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