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

dayjs.extend(buddhistEra);
dayjs.locale("th");

const { Title, Text } = Typography;
const { Option } = Select;

const thaiMonthMap = {
  "เธกเธเธฃเธฒเธเธก": 1,
  "เธเธธเธกเธ เธฒเธเธฑเธเธเน": 2,
  "เธกเธตเธเธฒเธเธก": 3,
  "เน€เธกเธฉเธฒเธขเธ": 4,
  "เธเธคเธฉเธ เธฒเธเธก": 5,
  "เธกเธดเธ–เธธเธเธฒเธขเธ": 6,
  "เธเธฃเธเธเธฒเธเธก": 7,
  "เธชเธดเธเธซเธฒเธเธก": 8,
  "เธเธฑเธเธขเธฒเธขเธ": 9,
  "เธ•เธธเธฅเธฒเธเธก": 10,
  "เธเธคเธจเธเธดเธเธฒเธขเธ": 11,
  "เธเธฑเธเธงเธฒเธเธก": 12,
};

// --- MAIN APP COMPONENT ---
export default function BillingSystem() {
  const { apartmentData, user, currentApartmentId } = persistMiddleware();

  const { addressLine, apartmentName, phones } = apartmentData?.result || {};


  const accountId = user?.userPayLoad?.user?.id;

  const { data, isError, isLoading, refetch } = useQuery({
    queryKey: ["listDataBill", accountId, currentApartmentId],
    queryFn: () => getDataBill(accountId, currentApartmentId),
    enabled: !!accountId,
  });




  const month = dayjs().format("MMMM")
  const monthNumber = thaiMonthMap[month]

  const year = dayjs().year() + 543




  const { data: dataBilling, isError: isErrorBilling, isLoading: isLoadingBilling, refetch: refetchBilling } = useQuery({
    queryKey: ["listBilling", accountId, currentApartmentId, monthNumber, year],
    queryFn: () => getBilling(accountId, monthNumber, year, currentApartmentId),
    enabled: !!accountId && !!monthNumber && !!year,
  });





  // ... state เน€เธ”เธดเธก
  const [isServiceModalVisible, setIsServiceModalVisible] = useState(false);
  const [selectedServices, setSelectedServices] = useState([]);

  // ๐‘ เน€เธเธดเนเธก State เธชเธณเธซเธฃเธฑเธเธเธฑเธ”เธเธฒเธฃเธ•เธฑเธงเน€เธฅเธทเธญเธ "เธญเธทเนเธเน"
  const [isOtherSelected, setIsOtherSelected] = useState(false);
  const [otherDescription, setOtherDescription] = useState("");
  const [otherAmount, setOtherAmount] = useState(0);


  const detailApartment = data?.apartment;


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
      phone: item.phone,
      isBilled: billedTenantIds.includes(item._id), // โ… เธกเธต flag เธชเธ–เธฒเธเธฐเนเธฅเนเธง
    }));
  }, [detailTenant, dataBilling, monthNumber, year]);





  // เธ”เธถเธเธเนเธญเธกเธนเธฅ services เธเธฒเธ detailApartment
  const services = detailApartment?.services;

  // เนเธเน useMemo เน€เธเธทเนเธญเธชเธฃเนเธฒเธ options เธชเธณเธซเธฃเธฑเธ Select
  const serviceOptions = useMemo(() => {
    // เธเธฃเธญเธเน€เธญเธฒเน€เธเธเธฒเธฐ service เธ—เธตเน enable เนเธฅเธฐเธกเธตเธเธทเนเธญ
    if (!services) return [];
    return services
      .filter((s) => s.enabled && s.name)
      .map((s) => ({
        name: s.name,
        price: s.price,
      }));
  }, [services]);


  const { control, setValue, getValues, watch, handleSubmit, reset, formState: { isValid } } = useForm({
    mode: 'onChange', // <--- เน€เธเธดเนเธกเธเธฃเธฃเธ—เธฑเธ”เธเธตเน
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
        electricFlatRate: 0, // เน€เธเธดเนเธกเธเธฃเธฃเธ—เธฑเธ”เธเธตเน
        waterPrevious: "",
        waterCurrent: "",
        waterRate: "",
        waterFlatRate: 0, // เน€เธเธดเนเธกเธเธฃเธฃเธ—เธฑเธ”เธเธตเน
      },
      additionalCharges: [

      ],
      discounts: [], // ๐‘ เน€เธเธดเนเธก state เธชเธณเธซเธฃเธฑเธเธชเนเธงเธเธฅเธ”
    },
  });

  const printRef = useRef();
  const formData = useWatch({ control });
  const selectedTenantId = watch("tenantId");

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

    if (selectedTenant) {
      setValue("tenantInfo", selectedTenant);
      setValue("roomCharges.monthlyRent", selectedTenant.price);
      setValue("utilities.electricPrevious", selectedTenant.prevElectric);
      setValue("utilities.waterPrevious", selectedTenant.prevWater);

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
      // เธ•เธฑเนเธเธฃเธฒเธเธฒเธ•เนเธญเธซเธเนเธงเธขเธเธญเธเธเนเธฒเนเธ
      if (electricMeter) {
        if (electricMeter.billingType === 'perUnit') {
          setValue("utilities.electricRate", electricMeter.rate);
        } else { // flatRate
          setValue("utilities.electricFlatRate", electricMeter.flatRate);
        }
      }

      // เธ•เธฑเนเธเธฃเธฒเธเธฒเธ•เนเธญเธซเธเนเธงเธขเธเธญเธเธเนเธฒเธเนเธณ
      if (waterMeter) {
        if (waterMeter.billingType === 'perUnit') {
          setValue("utilities.waterRate", waterMeter.rate);
        } else { // flatRate
          setValue("utilities.waterFlatRate", waterMeter.flatRate);
        }
      }
      if (selectedTenant.serviceUsage?.length > 0) {
        const additionalChargesFromTenant = selectedTenant.serviceUsage.map(
          (service) => ({
            id: service._id,
            description: service.name,
            amount: service.price,
            type: 'existing', // ๐‘ เธเธณเธซเธเธ” type เนเธซเธกเนเธชเธณเธซเธฃเธฑเธเธเธฃเธดเธเธฒเธฃเธ—เธตเนเธกเธตเธญเธขเธนเนเนเธฅเนเธง
          })
        );
        setValue("additionalCharges", additionalChargesFromTenant);
      } else {
        setValue("additionalCharges", []);
      }

    }
  }, [selectedTenantId, tenantDataForUI, detailApartment]); // 3. เธเธณ setValue เธญเธญเธ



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

  // 1. เธเธฑเธเธเนเธเธฑเธเธชเธณเธซเธฃเธฑเธเน€เธเธดเนเธกเนเธ–เธงเธ—เธตเนเน€เธเนเธ Dropdown เน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ
  const addServiceCharge = () => {
    const newCharge = {
      id: Date.now(),
      description: "", // เธเนเธฒเน€เธฃเธดเนเธกเธ•เนเธเน€เธเนเธเธงเนเธฒเธ
      amount: 0,
      type: "service", // << เน€เธเธดเนเธก type เน€เธเธทเนเธญเธฃเธฐเธเธธเธงเนเธฒเน€เธเนเธเธฃเธฒเธขเธเธฒเธฃเธเธฒเธ service
    };
    setValue("additionalCharges", [...formData.additionalCharges, newCharge]);
  };

  // 2. เธเธฑเธเธเนเธเธฑเธเธชเธณเธซเธฃเธฑเธเน€เธเธดเนเธกเนเธ–เธงเธ—เธตเนเน€เธเนเธ Input เธเธฃเธญเธเน€เธญเธ
  const addCustomCharge = () => {
    const newCharge = {
      id: Date.now(),
      description: "",
      amount: 0,
      type: "custom", // << เน€เธเธดเนเธก type เน€เธเธทเนเธญเธฃเธฐเธเธธเธงเนเธฒเน€เธเนเธเธฃเธฒเธขเธเธฒเธฃเธ—เธตเนเธเธฃเธญเธเน€เธญเธ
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

  // ... เธ เธฒเธขเนเธเธเธญเธกเนเธเน€เธเธเธ—เน PaymentSystem

  const additionalChargeColumns = [
    {
      title: "เธฃเธฒเธขเธเธฒเธฃ",
      dataIndex: "description",
      key: "description",
      render: (text, record, index) => {
        // เธ–เนเธฒเน€เธเนเธเธฃเธฒเธขเธเธฒเธฃเธ—เธตเนเธเธฃเธญเธเน€เธญเธ (custom) เนเธซเนเนเธชเธ”เธเน€เธเนเธ Input
        if (record.type === 'custom') {
          return (
            <Controller
              control={control}
              name={`additionalCharges.${index}.description`}
              render={({ field }) => <Input {...field} placeholder="เธฃเธฐเธเธธเธฃเธฒเธขเธเธฒเธฃ..." />}
            />
          );
        }
        // เธ–เนเธฒเน€เธเนเธเธฃเธฒเธขเธเธฒเธฃเธเธฒเธ service เธซเธฃเธทเธญ existing เนเธซเนเนเธชเธ”เธเน€เธเนเธ Text เธเธฃเธฃเธกเธ”เธฒ
        return text;
      },
    },
    {
      title: "เธเธณเธเธงเธเน€เธเธดเธ",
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
              prefix="เธฟ"
              style={{ width: "100%" }}
              // ๐‘ เธ–เนเธฒเน€เธเนเธ service เธซเธฃเธทเธญ existing เนเธซเน lock
              readOnly={record.type === 'service' || record.type === 'existing'}
            />
          )}
        />
      ),
    },
    {
      title: "เธ”เธณเน€เธเธดเธเธเธฒเธฃ",
      key: "action",
      width: "130px",
      align: "center",
      render: (_, record) => {
        // ๐‘ เธ–เนเธฒเน€เธเนเธเธเธฃเธดเธเธฒเธฃเธ—เธตเนเธกเธตเธญเธขเธนเนเนเธฅเนเธง (existing) เนเธกเนเธ•เนเธญเธเนเธชเธ”เธเธเธธเนเธกเธฅเธ
        if (record.type === 'existing') {
          return null; // เธซเธฃเธทเธญ <></>
        }
        // เธฃเธฒเธขเธเธฒเธฃเธญเธทเนเธเน เนเธชเธ”เธเธเธธเนเธกเธ”เธณเน€เธเธดเธเธเธฒเธฃ 3 เธเธธเนเธก (เนเธเนเนเธ / เธฅเธ / เธเธฑเธ”เธฅเธญเธ)
        return (
          <div style={{ display: "flex", justifyContent: "center", gap: 6 }}>
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => {
                // เธ•เธฑเธงเธญเธขเนเธฒเธ: เน€เธ•เธฃเธตเธขเธกเนเธเนเนเธเนเธ–เธงเธเธตเน (เธชเธฒเธกเธฒเธฃเธ–เธ•เนเธญเน€เธ•เธดเธกเธเธญเธฃเนเธกเนเธเนเนเธเนเธ”เนเธ เธฒเธขเธซเธฅเธฑเธ)
                console.log("เนเธเนเนเธเธฃเธฒเธขเธเธฒเธฃ:", record);
                message.info("เน€เธ•เธฃเธตเธขเธกเนเธเนเนเธเธฃเธฒเธขเธเธฒเธฃ: " + record.description);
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
              เธฅเธ
            </Button>
            <Button
              type="text"
              icon={<CopyOutlined />}
              onClick={() => {
                const text = `${record.description}: ${record.amount} เธเธฒเธ—`;
                navigator.clipboard.writeText(text).then(() => {
                  message.success("เธเธฑเธ”เธฅเธญเธเธฃเธฒเธขเธเธฒเธฃเนเธฅเนเธง");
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
              เธเธฑเธ”เธฅเธญเธ
            </Button>
          </div>
        );
      },
    },
  ];

  // ... เธ เธฒเธขเนเธเธเธญเธกเนเธเน€เธเธเธ—เน PaymentSystem

  // เธเธฑเธเธเนเธเธฑเธเน€เธเธดเนเธกเธชเนเธงเธเธฅเธ”
  const addDiscount = () => {
    const newDiscount = { id: Date.now(), description: "เธชเนเธงเธเธฅเธ”เธเธดเน€เธจเธฉ", amount: 100 };
    setValue("discounts", [...formData.discounts, newDiscount]);
  };

  // เธเธฑเธเธเนเธเธฑเธเธฅเธเธชเนเธงเธเธฅเธ”
  const removeDiscount = (id) => {
    setValue(
      "discounts",
      formData.discounts.filter((discount) => discount.id !== id)
    );
  };






  const handleOkBilling = async () => {
    // 1. เธ•เธฃเธงเธเธชเธญเธเธเนเธญเธกเธนเธฅเน€เธเธทเนเธญเธเธ•เนเธ
    if (!formData.tenantInfo?.id) {
      message.error("เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธเธนเนเน€เธเนเธฒเธเนเธญเธเธ—เธณเธเธฒเธฃเธเธฑเธเธ—เธถเธ");
      return;
    }

    // 2. เธ”เธถเธเธเนเธญเธกเธนเธฅเธ—เธตเนเธเธณเน€เธเนเธเธ—เธฑเนเธเธซเธกเธ”เธเธฒเธ form state เนเธฅเธฐเธเนเธฒเธ—เธตเนเธเธณเธเธงเธ“เนเธงเน
    const {
      tenantInfo,
      billingPeriod,
      roomCharges,
      utilities,
      additionalCharges,
      discounts
    } = formData;


    // เธ”เธถเธเธเนเธฒเธ—เธตเนเธเธณเธเธงเธ“เนเธงเนเธเธญเธเธเธญเธฃเนเธก
    const { electricUsage, waterUsage, electricCost, waterCost } = calculateUtilities();
    const grandTotal = calculateTotal();

    // 3. เธชเธฃเนเธฒเธ Payload เธ—เธตเนเธชเธกเธเธนเธฃเธ“เนเธชเธณเธซเธฃเธฑเธเธชเนเธเนเธเธเธฑเธเธ—เธถเธ

    const mountName = billingPeriod.month
    const mountNumber = thaiMonthMap[mountName] || null

    console.log(`โฉโฉ:โฉโฉ๐จ ~ tenantInfo :`, tenantInfo);
    console.log(`โฉโฉ:โฉโฉ๐จ ~ detailApartment :`, detailApartment);
    const billPayload = {
      // เธเนเธญเธกเธนเธฅเธเธนเนเธฃเธฑเธเธเธดเธฅเนเธฅเธฐเธญเธเธฒเธฃเนเธ•เน€เธกเธเธ•เน
      accountId: accountId,
      tenantId: tenantInfo.id,
      roomNumber: tenantInfo.roomNumber,
      apartmentId: detailApartment?._id,

      // เธเนเธญเธกเธนเธฅเธฃเธญเธเธเธดเธฅ
      billingPeriod: {
        month: thaiMonthMap[billingPeriod.month] || null,
        year: billingPeriod.year,
      },

      // เธงเธฑเธเธ—เธตเนเธญเธญเธเธเธดเธฅเนเธฅเธฐเธงเธฑเธเธเธฃเธเธเธณเธซเธเธ” (เธ•เธฑเธงเธญเธขเนเธฒเธ: เธเธฃเธเธเธณเธซเธเธ”เนเธ 7 เธงเธฑเธ)
      issueDate: dayjs().toISOString(),
      dueDate: dayjs().add(1, 'month').date(detailApartment?.billingSettings?.paymentDueDate || 5).endOf('day').toISOString(),


      // เธฃเธฒเธขเธเธฒเธฃเธเนเธฒเนเธเนเธเนเธฒเธขเธซเธฅเธฑเธ
      roomCharge: {
        monthlyRent: roomCharges.monthlyRent || 0,
        previousBalance: roomCharges.previousBalance || 0,
      },

      // เธฃเธฒเธขเธเธฒเธฃเธเนเธฒเธเนเธณ-เธเนเธฒเนเธ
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

      // เธฃเธฒเธขเธเธฒเธฃเธญเธทเนเธเน
      otherCharges: additionalCharges.map(charge => ({
        description: charge.description,
        amount: charge.amount,
      })),

      // เธฃเธฒเธขเธเธฒเธฃเธชเนเธงเธเธฅเธ”
      discounts: discounts.map(discount => ({
        description: discount.description,
        amount: discount.amount,
      })),

      // เธขเธญเธ”เธฃเธงเธก
      subTotal: (roomCharges.monthlyRent || 0) + electricCost + waterCost + additionalCharges.reduce((sum, charge) => sum + charge.amount, 0),
      totalDiscount: discounts.reduce((sum, d) => sum + d.amount, 0),
      totalAmount: grandTotal,

      // เธชเธ–เธฒเธเธฐเน€เธฃเธดเนเธกเธ•เนเธเธเธญเธเธเธดเธฅ
      status: 'unpaid',
    };
    console.log(`โฉโฉ:โฉโฉ๐จ ~ billPayload :`, billPayload);






    try {

      const res = await createBilling(billPayload)

      reset()

      if (res.success === true) {
        toast.success(`เธชเธฃเนเธฒเธเธเธดเธฅเธชเธณเน€เธฃเนเธ`)
      }
      if (res.success === false) {
        throw res.error
      }

      message.success("เธชเธฃเนเธฒเธเธเนเธญเธกเธนเธฅเธชเธณเธซเธฃเธฑเธเธชเนเธเนเธเธเธฑเธเธ—เธถเธเธชเธณเน€เธฃเนเธเนเธฅเนเธง (เธ”เธนเนเธ Console)");

    } catch (error) {
      console.log(`โฉโฉ:โฉโฉ๐จ ~ handleOkBilling ~ error :`, error);

      toast.error(error)
    }
  };
  // ... เธ เธฒเธขเนเธเธเธญเธกเนเธเน€เธเธเธ—เน PaymentSystem

  // ...



  const handleAddSelectedServices = () => {
    // 1. เธเธฑเธ”เธเธฒเธฃเธเธฑเธ Service เธ—เธตเนเธกเธตเธญเธขเธนเนเนเธฅเนเธง (เน€เธซเธกเธทเธญเธเน€เธ”เธดเธก)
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

    // 2. เธเธฑเธ”เธเธฒเธฃเธเธฑเธเธฃเธฒเธขเธเธฒเธฃ "เธญเธทเนเธเน" เธ–เนเธฒเธ–เธนเธเน€เธฅเธทเธญเธเนเธฅเธฐเธเธฃเธญเธเธเนเธญเธกเธนเธฅ
    if (isOtherSelected && otherDescription && otherAmount > 0) {
      const otherCharge = {
        id: `${Date.now()}-other`,
        description: otherDescription,
        amount: otherAmount,
        type: 'custom', // "เธญเธทเนเธเน" เธ–เธทเธญเน€เธเนเธ type custom
      };
      allNewCharges.push(otherCharge);
    }

    // 3. เน€เธเธดเนเธกเธฃเธฒเธขเธเธฒเธฃเนเธซเธกเนเธ—เธฑเนเธเธซเธกเธ”เน€เธเนเธฒเนเธเนเธเธ•เธฒเธฃเธฒเธ
    const existingDescriptions = formData.additionalCharges.map(c => c.description);
    const chargesToAdd = allNewCharges.filter(c => !existingDescriptions.includes(c.description));

    setValue("additionalCharges", [...formData.additionalCharges, ...chargesToAdd]);

    // 4. เธเธดเธ” Modal เนเธฅเธฐเธฃเธตเน€เธเนเธ• State เธ—เธฑเนเธเธซเธกเธ”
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

      />
    </>
  );
}
