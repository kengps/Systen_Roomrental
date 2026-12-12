import {
  DeleteOutlined,
  EditOutlined,
  CopyOutlined
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Input,
  InputNumber,
  Select,
  Typography,
  message
} from "antd";
import dayjs from "dayjs";
import "dayjs/locale/th";
import buddhistEra from "dayjs/plugin/buddhistEra";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from 'react-toastify';
import { createBilling, getBilling, getDataBill } from "../../../service/api/bill";
import persistMiddleware from "../../../service/zustand/middleware/persistMiddleware";
import BillingForm from "../components/billing-payment/BillingForm";
import IssuedBills from "../components/billing-payment/IssuedBills";

dayjs.extend(buddhistEra);
dayjs.locale("th");

const { Title, Text } = Typography;
const { Option } = Select;

const thaiMonthMap = {
  "มกราคม": 1,
  "กุมภาพันธ์": 2,
  "มีนาคม": 3,
  "เมษายน": 4,
  "พฤษภาคม": 5,
  "มิถุนายน": 6,
  "กรกฎาคม": 7,
  "สิงหาคม": 8,
  "กันยายน": 9,
  "ตุลาคม": 10,
  "พฤศจิกายน": 11,
  "ธันวาคม": 12,
};

// ครบกำหนด = วันที่ dueDay ของเดือนถัดจากรอบบิล; ถ้าวันนั้นผ่านไปแล้ว (บิลย้อนหลัง) ใช้ dueDay ครั้งถัดไปนับจากวันนี้
const dueDateFor = (period, dueDay) => {
  const m = thaiMonthMap[period?.month];
  const now = dayjs();
  let due = m && period?.year
    ? now.startOf("month").year(period.year - 543).month(m - 1).add(1, "month").date(dueDay).endOf("day")
    : now.add(1, "month").date(dueDay).endOf("day");
  if (due.isBefore(now)) {
    due = now.date(dueDay).endOf("day");
    if (due.isBefore(now)) due = now.startOf("month").add(1, "month").date(dueDay).endOf("day");
  }
  return due.toISOString();
};

// --- MAIN APP COMPONENT ---
export default function BillingSystem() {
  const { apartmentData, user, currentApartmentId } = persistMiddleware();

  const { addressLine, apartmentName, phones } = apartmentData?.result || {};


  const accountId = user?.userPayLoad?.user?.id;





  const { control, setValue, getValues, watch, handleSubmit, reset, formState: { isValid } } = useForm({
    mode: 'onChange', // <--- เพิ่มบรรทัดนี้
    defaultValues: {
      tenantId: "",
      tenantInfo: "",
      billingPeriod: {
        month: dayjs().format("MMMM"),
        year: dayjs().year() + 543,
      },
      roomCharges: {
        monthlyRent: "",
        deposit: 0,
        internetFee: "",
        previousBalance: "",
      },
      utilities: {
        electricPrevious: "",
        electricCurrent: "",
        electricRate: "",
        electricFlatRate: 0, // เพิ่มบรรทัดนี้
        waterPrevious: "",
        waterCurrent: "",
        waterRate: "",
        waterFlatRate: 0, // เพิ่มบรรทัดนี้
      },
      additionalCharges: [

      ],
      discounts: [], // 👈 เพิ่ม state สำหรับส่วนลด
    },
  });

  // รอบบิลมาจากช่อง "เดือน/ปี" ในฟอร์ม (เดิมล็อกเป็นเดือนปัจจุบัน → ออกบิลย้อนหลังไม่ได้)
  const billingPeriodValue = useWatch({ control, name: "billingPeriod" });
  const monthNumber = thaiMonthMap[billingPeriodValue?.month];
  const year = billingPeriodValue?.year;

  // ข้อมูลออกบิล "ของรอบที่เลือก": อัตราค่าน้ำ/ไฟและราคาค่าบริการที่มีผลกับรอบนั้น
  // (เจ้าของเปลี่ยนอัตราไว้ให้มีผลรอบหน้า → บิลรอบนี้/ย้อนหลังยังใช้อัตราเดิม)
  const { data, isError, isLoading, refetch } = useQuery({
    queryKey: ["listDataBill", accountId, currentApartmentId, monthNumber, year],
    queryFn: () => getDataBill(accountId, currentApartmentId, monthNumber, year),
    enabled: !!accountId && !!monthNumber && !!year,
    placeholderData: (prev) => prev,
  });




  const { data: dataBilling, isError: isErrorBilling, isLoading: isLoadingBilling, refetch: refetchBilling } = useQuery({
    queryKey: ["listBilling", accountId, currentApartmentId, monthNumber, year],
    queryFn: () => getBilling(accountId, monthNumber, year, currentApartmentId),
    enabled: !!accountId && !!monthNumber && !!year,
  });





  // ... state เดิม
  const [isServiceModalVisible, setIsServiceModalVisible] = useState(false);
  const [selectedServices, setSelectedServices] = useState([]);

  // 👇 เพิ่ม State สำหรับจัดการตัวเลือก "อื่นๆ"
  const [isOtherSelected, setIsOtherSelected] = useState(false);
  const [otherDescription, setOtherDescription] = useState("");
  const [otherAmount, setOtherAmount] = useState(0);


  const detailApartment = data?.apartment;

  // รอบตัดบิลของหอ (ตั้งได้ที่ ตั้งค่าอพาร์ทเมนท์ → "ตัดรอบวันที่")
  // ออกบิลของเดือนนั้นได้เฉพาะเมื่อถึงวันตัดรอบของเดือนนั้นแล้ว
  const cutoffDay = Number(detailApartment?.billingSettings?.cutoffDate) || 26;

  const billingGate = useMemo(() => {
    if (!monthNumber || !year || !detailApartment) return { blocked: false };

    const periodStart = dayjs().startOf("month").year(year - 543).month(monthNumber - 1);
    const day = Math.min(cutoffDay, periodStart.daysInMonth());
    const cutoff = periodStart.date(day).startOf("day");
    const today = dayjs().startOf("day");
    const blocked = today.isBefore(cutoff);

    return {
      blocked,
      cutoffDay: day,
      cutoffLabel: cutoff.format("D MMMM BBBB"),
      daysLeft: Math.max(0, cutoff.diff(today, "day")),
      periodLabel: `${billingPeriodValue?.month || ""} ${year || ""}`.trim(),
    };
  }, [monthNumber, year, cutoffDay, detailApartment, billingPeriodValue?.month]);


  const detailTenant = data?.tenants;
  console.log(`โฉโฉ:โฉโฉ๐จ ~ detailTenant :`, detailTenant);






  const apartmentInfoForUI = {
    name: apartmentName,
    address: addressLine,
    phone: phones,
  };




  const tenantDataForUI = useMemo(() => {
    if (!detailTenant || !dataBilling) return [];

    const billedTenantIds = Array.isArray(dataBilling?.data)
      ? dataBilling.data
        .filter(
          (bill) =>
            // บิลที่ยกเลิกแล้วไม่นับ (ออกบิลใหม่ของเดือนนั้นได้)
            String(bill.status || '').trim() !== 'cancelled' &&
            bill.billingPeriod.month === monthNumber &&
            bill.billingPeriod.year === year
        )
        .map((bill) => bill.tenant)
      : [];

    return detailTenant.map((item) => ({
      id: item._id,
      name: `${item.firstName} ${item.lastName}`,
      floor: item.room.floor,
      roomNumber: item.room.roomNumber,
      price: item.room.price,
      prevWater: item.room.unitMeter.water,
      prevElectric: item.room.unitMeter.electric,
      serviceUsage: item.serviceUsage,
      meterReading: item.meterReading, // เลขมิเตอร์ที่นำเข้าไว้ของรอบนี้ (ถ้ามี)
      repairCharges: item.repairCharges || [], // ค่าซ่อมที่เจ้าของหอเลือกเก็บจากผู้เช่า (ยังไม่เข้าบิล)
      phone: item.phone,
      isBilled: billedTenantIds.includes(item._id), // ✅ มี flag สถานะแล้ว
    }));
  }, [detailTenant, dataBilling, monthNumber, year]);





  // ดึงข้อมูล services จาก detailApartment
  const services = detailApartment?.services;

  // ใช้ useMemo เพื่อสร้าง options สำหรับ Select
  const serviceOptions = useMemo(() => {
    // กรองเอาเฉพาะ service ที่ enable และมีชื่อ
    if (!services) return [];
    return services
      .filter((s) => s.enabled && s.name)
      .map((s) => ({
        name: s.name,
        price: s.price,
      }));
  }, [services]);


  const printRef = useRef();
  const formData = useWatch({ control });
  const selectedTenantId = watch("tenantId");

  // เปลี่ยนเดือนแล้วห้องที่เลือกไว้มีบิลของเดือนนั้นอยู่แล้ว → ล้างฟอร์ม (คงเดือนที่เลือกไว้)
  useEffect(() => {
    const t = tenantDataForUI.find((x) => x.id === selectedTenantId);
    if (t?.isBilled) {
      const keep = getValues("billingPeriod");
      reset();
      setValue("billingPeriod", keep);
      message.info(`ห้อง ${t.roomNumber} ออกบิลเดือน ${keep?.month} ${keep?.year} ไปแล้ว`);
    }
  }, [tenantDataForUI]); // eslint-disable-line react-hooks/exhaustive-deps

  const isFormDisabled = !selectedTenantId;

  const prevElectricMeter = useWatch({
    control,
    name: "utilities.electricPrevious"
  })
  const prevWaterMeter = useWatch({
    control,
    name: "utilities.waterPrevious"
  })



  useEffect(() => {
    const selectedTenant = tenantDataForUI?.find(
      (t) => t.id === selectedTenantId
    );

    const electricMeter = detailApartment?.meters?.find(
      (m) => m.meterType === "electric"
    );
    const waterMeter = detailApartment?.meters?.find(
      (m) => m.meterType === "water"
    );

    // ห้องที่ออกบิลเดือนนี้แล้ว: เอฟเฟกต์ด้านบนล้างฟอร์มให้ อย่าเติมค่ากลับ
    if (selectedTenant && !selectedTenant.isBilled) {
      setValue("tenantInfo", selectedTenant);
      setValue("roomCharges.monthlyRent", selectedTenant.price);
      setValue("utilities.electricPrevious", selectedTenant.prevElectric);
      setValue("utilities.waterPrevious", selectedTenant.prevWater);

      // มีเลขมิเตอร์ที่นำเข้าไว้ของรอบนี้ → เติมเลขเดิม/เลขใหม่ให้เลย
      const mr = selectedTenant.meterReading;
      if (mr?.electric?.current != null) {
        setValue("utilities.electricPrevious", mr.electric.previous ?? selectedTenant.prevElectric);
        setValue("utilities.electricCurrent", mr.electric.current);
      }
      if (mr?.water?.current != null) {
        setValue("utilities.waterPrevious", mr.water.previous ?? selectedTenant.prevWater);
        setValue("utilities.waterCurrent", mr.water.current);
      }

      if (electricMeter) {
        const rate =
          electricMeter.billingType === "perUnit"
            ? electricMeter.rate
            : electricMeter.flatRate;
        setValue("utilities.electricRate", rate);
      }

      if (waterMeter) {
        const rate =
          waterMeter.billingType === "perUnit"
            ? waterMeter.rate
            : waterMeter.flatRate;
        setValue("utilities.waterRate", rate);
      }
      // ตั้งราคาต่อหน่วยของค่าไฟ
      if (electricMeter) {
        if (electricMeter.billingType === 'perUnit') {
          setValue("utilities.electricRate", electricMeter.rate);
        } else { // flatRate
          setValue("utilities.electricFlatRate", electricMeter.flatRate);
        }
      }

      // ตั้งราคาต่อหน่วยของค่าน้ำ
      if (waterMeter) {
        if (waterMeter.billingType === 'perUnit') {
          setValue("utilities.waterRate", waterMeter.rate);
        } else { // flatRate
          setValue("utilities.waterFlatRate", waterMeter.flatRate);
        }
      }
      const additionalChargesFromTenant = (selectedTenant.serviceUsage || []).map(
        (service) => ({
          id: service._id,
          description: service.name,
          amount: service.price,
          type: 'existing', // 👈 กำหนด type ใหม่สำหรับบริการที่มีอยู่แล้ว
        })
      );
      // ค่าซ่อมที่ต้องเก็บจากผู้เช่า → เติมเป็นรายการอื่นๆ (ลบออกได้ถ้าไม่ต้องการเก็บรอบนี้)
      const repairCharges = (selectedTenant.repairCharges || []).map((r) => ({
        id: `repair-${r._id}`,
        repairId: r._id,
        description: `ค่าซ่อม #${r.number} ${r.title}`.slice(0, 100),
        amount: Number(r.amount) || 0,
        type: 'repair',
      }));
      setValue("additionalCharges", [...additionalChargesFromTenant, ...repairCharges]);

    }
  }, [selectedTenantId, tenantDataForUI, detailApartment]); // 3. นำ setValue ออก



  const electricMeter = detailApartment?.meters?.find(
    (m) => m.meterType === "electric"
  );
  const waterMeter = detailApartment?.meters?.find(
    (m) => m.meterType === "water"
  );

  const calculateUtilities = () => {
    const { utilities } = formData;
    let electricCost = 0;
    let waterCost = 0;
    let electricUsage = 0;
    let waterUsage = 0;

    // Calculate Electric Cost
    if (electricMeter?.billingType === "flatRate") {
      electricCost = utilities.electricFlatRate || 0;
    } else {
      electricUsage = Math.max(
        0,
        utilities.electricCurrent - utilities.electricPrevious
      );
      electricCost = electricUsage * utilities.electricRate;
    }

    // Calculate Water Cost
    if (waterMeter?.billingType === "flatRate") {
      waterCost = utilities.waterFlatRate || 0;
    } else {
      waterUsage = Math.max(
        0,
        utilities.waterCurrent - utilities.waterPrevious
      );
      waterCost = waterUsage * utilities.waterRate;
    }

    return { electricUsage, electricCost, waterUsage, waterCost };
  };

  const { electricUsage, waterUsage, electricCost, waterCost } =
    calculateUtilities();

  const calculateTotal = () => {
    const { roomCharges, additionalCharges, discounts } = formData;


    const monthlyTotal =
      (roomCharges.monthlyRent || 0) + (roomCharges.internetFee || 0);
    const utilitiesTotal = (electricCost || 0) + (waterCost || 0);
    const additionalTotal = additionalCharges.reduce(
      (sum, charge) => sum + (charge.amount || 0),
      0
    );

    const discountsTotal = discounts.reduce(
      (sum, charge) => sum + (charge.amount || 0),
      0
    );

    const subtotal =
      monthlyTotal +
      utilitiesTotal +
      additionalTotal +
      (roomCharges.previousBalance || 0);
    return subtotal - (roomCharges.deposit || 0) - (discountsTotal || 0);
  };


  const total = calculateTotal();

  // 1. ฟังก์ชันสำหรับเพิ่มแถวที่เป็น Dropdown เลือกบริการ
  const addServiceCharge = () => {
    const newCharge = {
      id: Date.now(),
      description: "", // ค่าเริ่มต้นเป็นว่าง
      amount: 0,
      type: "service", // << เพิ่ม type เพื่อระบุว่าเป็นรายการจาก service
    };
    setValue("additionalCharges", [...formData.additionalCharges, newCharge]);
  };

  // 2. ฟังก์ชันสำหรับเพิ่มแถวที่เป็น Input กรอกเอง
  const addCustomCharge = () => {
    const newCharge = {
      id: Date.now(),
      description: "",
      amount: 0,
      type: "custom", // << เพิ่ม type เพื่อระบุว่าเป็นรายการที่กรอกเอง
    };
    setValue("additionalCharges", [...formData.additionalCharges, newCharge]);
  };
  const addCharge = () => {
    const newCharge = { id: Date.now(), description: "", amount: 0 };
    setValue("additionalCharges", [...formData.additionalCharges, newCharge]);
  };

  const removeCharge = (id) => {
    setValue(
      "additionalCharges",
      formData.additionalCharges.filter((charge) => charge.id !== id)
    );
  };

  // ... ภายในคอมโพเนนท์ PaymentSystem

  const additionalChargeColumns = [
    {
      title: "รายการ",
      dataIndex: "description",
      key: "description",
      render: (text, record, index) => {
        // ถ้าเป็นรายการที่กรอกเอง (custom) ให้แสดงเป็น Input
        if (record.type === 'custom') {
          return (
            <Controller
              control={control}
              name={`additionalCharges.${index}.description`}
              render={({ field }) => <Input {...field} placeholder="ระบุรายการ..." />}
            />
          );
        }
        // ถ้าเป็นรายการจาก service หรือ existing ให้แสดงเป็น Text ธรรมดา
        return text;
      },
    },
    {
      title: "จำนวนเงิน",
      dataIndex: "amount",
      key: "amount",
      width: "150px",
      render: (text, record, index) => (
        <Controller
          control={control}
          name={`additionalCharges.${index}.amount`}
          render={({ field }) => (
            <InputNumber
              {...field}
              prefix="฿"
              style={{ width: "100%" }}
              // 👈 ถ้าเป็น service หรือ existing ให้ lock
              readOnly={record.type === 'service' || record.type === 'existing'}
            />
          )}
        />
      ),
    },
    {
      title: "ดำเนินการ",
      key: "action",
      width: "130px",
      align: "center",
      render: (_, record) => {
        // 👈 ถ้าเป็นบริการที่มีอยู่แล้ว (existing) ไม่ต้องแสดงปุ่มลบ
        if (record.type === 'existing') {
          return null; // หรือ <></>
        }
        // รายการอื่นๆ แสดงปุ่มดำเนินการ 3 ปุ่ม (แก้ไข / ลบ / คัดลอก)
        return (
          <div style={{ display: "flex", justifyContent: "center", gap: 6 }}>
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => {
                // ตัวอย่าง: เตรียมแก้ไขแถวนี้ (สามารถต่อเติมฟอร์มแก้ไขได้ภายหลัง)
                console.log("แก้ไขรายการ:", record);
                message.info("เตรียมแก้ไขรายการ: " + record.description);
              }}
              style={{
                color: "#1890ff",
                borderColor: "#1890ff",
                padding: "4px 10px",
                borderRadius: "4px",
                fontSize: "12px",
              }}
            >
              เนเธเนเนเธ
            </Button>
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={() => removeCharge(record.id)}
              style={{
                color: "#f5222d",
                borderColor: "#f5222d",
                padding: "4px 10px",
                borderRadius: "4px",
                fontSize: "12px",
              }}
            >
              ลบ
            </Button>
            <Button
              type="text"
              icon={<CopyOutlined />}
              onClick={() => {
                const text = `${record.description}: ${record.amount} บาท`;
                navigator.clipboard.writeText(text).then(() => {
                  message.success("คัดลอกรายการแล้ว");
                });
              }}
              style={{
                color: "#52c41a",
                borderColor: "#52c41a",
                padding: "4px 10px",
                borderRadius: "4px",
                fontSize: "12px",
              }}
            >
              คัดลอก
            </Button>
          </div>
        );
      },
    },
  ];

  // ... ภายในคอมโพเนนท์ PaymentSystem

  // ฟังก์ชันเพิ่มส่วนลด
  const addDiscount = () => {
    const newDiscount = { id: Date.now(), description: "ส่วนลดพิเศษ", amount: 100 };
    setValue("discounts", [...formData.discounts, newDiscount]);
  };

  // ฟังก์ชันลบส่วนลด
  const removeDiscount = (id) => {
    setValue(
      "discounts",
      formData.discounts.filter((discount) => discount.id !== id)
    );
  };






  const handleOkBilling = async () => {
    // 0. ยังไม่ถึงวันตัดรอบบิลของเดือนที่เลือก → ห้ามออกบิล
    if (billingGate.blocked) {
      message.error(`ยังไม่ครบรอบตัดบิล — ออกบิลได้ตั้งแต่วันที่ ${billingGate.cutoffLabel}`);
      return;
    }

    // 1. ตรวจสอบข้อมูลเบื้องต้น
    if (!formData.tenantInfo?.id) {
      message.error("กรุณาเลือกผู้เช่าก่อนทำการบันทึก");
      return;
    }

    // 2. ดึงข้อมูลที่จำเป็นทั้งหมดจาก form state และค่าที่คำนวณไว้
    const {
      tenantInfo,
      billingPeriod,
      roomCharges,
      utilities,
      additionalCharges,
      discounts
    } = formData;


    // ดึงค่าที่คำนวณไว้นอกฟอร์ม
    const { electricUsage, waterUsage, electricCost, waterCost } = calculateUtilities();
    const grandTotal = calculateTotal();

    // 3. สร้าง Payload ที่สมบูรณ์สำหรับส่งไปบันทึก

    const mountName = billingPeriod.month
    const mountNumber = thaiMonthMap[mountName] || null

    console.log(`โฉโฉ:โฉโฉ๐จ ~ tenantInfo :`, tenantInfo);
    console.log(`โฉโฉ:โฉโฉ๐จ ~ detailApartment :`, detailApartment);
    const billPayload = {
      // ข้อมูลผู้รับบิลและอพาร์ตเมนต์
      accountId: accountId,
      tenantId: tenantInfo.id,
      roomNumber: tenantInfo.roomNumber,
      apartmentId: detailApartment?._id,

      // ข้อมูลรอบบิล
      billingPeriod: {
        month: thaiMonthMap[billingPeriod.month] || null,
        year: billingPeriod.year,
      },

      // วันที่ออกบิลและวันครบกำหนด (ตัวอย่าง: ครบกำหนดใน 7 วัน)
      issueDate: dayjs().toISOString(),
      dueDate: dueDateFor(billingPeriod, detailApartment?.billingSettings?.paymentDueDate || 5),


      // รายการค่าใช้จ่ายหลัก
      roomCharge: {
        monthlyRent: roomCharges.monthlyRent || 0,
        previousBalance: roomCharges.previousBalance || 0,
      },

      // รายการค่าน้ำ-ค่าไฟ
      utilityCharges: {
        electricity: {
          billingType: electricMeter?.billingType,
          previousReading: utilities.electricPrevious || 0,
          currentReading: utilities.electricCurrent || 0,
          usage: electricUsage,
          rate: utilities.electricRate || 0,
          flatRate: utilities.electricFlatRate || 0,
          cost: electricCost,
        },
        water: {
          billingType: waterMeter?.billingType,
          previousReading: utilities.waterPrevious || 0,
          currentReading: utilities.waterCurrent || 0,
          usage: waterUsage,
          rate: utilities.waterRate || 0,
          flatRate: utilities.waterFlatRate || 0,
          cost: waterCost,
        },
      },

      // รายการอื่นๆ
      otherCharges: additionalCharges.map(charge => ({
        description: charge.description,
        amount: charge.amount,
      })),

      // รายการส่วนลด
      discounts: discounts.map(discount => ({
        description: discount.description,
        amount: discount.amount,
      })),

      // ค่าซ่อมที่รวมในบิลนี้ (server ทำเครื่องหมายว่าเข้าบิลแล้ว)
      repairIds: additionalCharges.filter((c) => c.repairId).map((c) => c.repairId),

      // ยอดรวม
      subTotal: (roomCharges.monthlyRent || 0) + electricCost + waterCost + additionalCharges.reduce((sum, charge) => sum + charge.amount, 0),
      totalDiscount: discounts.reduce((sum, d) => sum + d.amount, 0),
      totalAmount: grandTotal,

      // สถานะเริ่มต้นของบิล
      status: 'unpaid',
    };
    console.log(`โฉโฉ:โฉโฉ๐จ ~ billPayload :`, billPayload);






    try {

      const res = await createBilling(billPayload)

      // ล้างฟอร์มแต่คงเดือนที่เลือกไว้ (ออกบิลย้อนหลังหลายห้องต่อเนื่องได้)
      const keepPeriod = getValues("billingPeriod");
      reset()
      setValue("billingPeriod", keepPeriod);
      refetchBilling();

      if (res.success === true) {
        toast.success(`สร้างบิลสำเร็จ`)
      }
      if (res.success === false) {
        throw res.error
      }

      message.success("สร้างข้อมูลสำหรับส่งไปบันทึกสำเร็จแล้ว (ดูใน Console)");

    } catch (error) {
      console.log(`โฉโฉ:โฉโฉ๐จ ~ handleOkBilling ~ error :`, error);

      toast.error(error)
    }
  };
  // ... ภายในคอมโพเนนท์ PaymentSystem

  // ...



  const handleAddSelectedServices = () => {
    // 1. จัดการกับ Service ที่มีอยู่แล้ว (เหมือนเดิม)
    const newChargesFromList = selectedServices.map(serviceName => {
      const service = serviceOptions.find(s => s.name === serviceName);
      return {
        id: `${Date.now()}-${service.name}`,
        description: service.name,
        amount: service.price,
        type: 'service',
      };
    });

    let allNewCharges = [...newChargesFromList];

    // 2. จัดการกับรายการ "อื่นๆ" ถ้าถูกเลือกและกรอกข้อมูล
    if (isOtherSelected && otherDescription && otherAmount > 0) {
      const otherCharge = {
        id: `${Date.now()}-other`,
        description: otherDescription,
        amount: otherAmount,
        type: 'custom', // "อื่นๆ" ถือเป็น type custom
      };
      allNewCharges.push(otherCharge);
    }

    // 3. เพิ่มรายการใหม่ทั้งหมดเข้าไปในตาราง
    const existingDescriptions = formData.additionalCharges.map(c => c.description);
    const chargesToAdd = allNewCharges.filter(c => !existingDescriptions.includes(c.description));

    setValue("additionalCharges", [...formData.additionalCharges, ...chargesToAdd]);

    // 4. ปิด Modal และรีเซ็ต State ทั้งหมด
    setIsServiceModalVisible(false);
    setSelectedServices([]);
    setIsOtherSelected(false);
    setOtherDescription("");
    setOtherAmount(0);
  };



  return (
    <>
      <BillingForm
        control={control}
        tenantDataForUI={tenantDataForUI}
        formData={formData}
        electricMeter={electricMeter}
        electricCost={electricCost}
        total={total}
        handleOkBilling={handleOkBilling}
        isValid={isValid}
        isFormDisabled={isFormDisabled}
        billingGate={billingGate}

        waterMeter={waterMeter}
        waterCost={waterCost}
        waterUsage={waterUsage}
        setIsServiceModalVisible={setIsServiceModalVisible}
        isServiceModalVisible={isServiceModalVisible}


        addDiscount={addDiscount}
        printRef={printRef}
        apartmentInfoForUI={apartmentInfoForUI}
        phones={phones}

        handleAddSelectedServices={handleAddSelectedServices}
        setSelectedServices={setSelectedServices}
        serviceOptions={serviceOptions}
        selectedServices={selectedServices}
        isOtherSelected={isOtherSelected}
        electricUsage={electricUsage}
        additionalChargeColumns={additionalChargeColumns}
        getValues={getValues}
        removeDiscount={removeDiscount}
        // modal "อื่นๆ" ใน BillingForm ใช้ค่าเหล่านี้ (เดิมไม่ได้ส่งไป → error ตอนเลือก "อื่นๆ")
        setIsOtherSelected={setIsOtherSelected}
        otherDescription={otherDescription}
        setOtherDescription={setOtherDescription}
        otherAmount={otherAmount}
        setOtherAmount={setOtherAmount}
      />
      {/* บิลที่ออกแล้ว: ดึงกลับ → แก้ไข → ส่งใหม่ */}
      <div style={{ padding: "0 16px 48px" }}>
        <IssuedBills accountId={accountId} apartmentId={currentApartmentId} tenants={detailTenant || []} />
      </div>
    </>
  );
}
