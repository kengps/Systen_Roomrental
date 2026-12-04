
const mongoose = require('mongoose')


const socialAccountSchema = new mongoose.Schema({
    accountId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Account',
        // required: true,
    },
    // ผู้เช่า: tenantId / เจ้าของหอ-staff: accountId + apartmentId (role = 'staff')
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: function () { return this.role !== 'staff' },
    },
    role: {
        type: String,
        enum: ['tenant', 'staff'],
        default: 'tenant',
    },
    apartmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Apartment',
    },
    socialName: {
        type: String,
        enum: ['line', 'telegram', 'email', 'facebook'],
        required: true,
    },
    socialId: {
        type: String,
        required: true,
    },
    socialUsername: {
        type: String,
        required: false,
    },
    socialDisplayName: {
        type: String,
        // required: false,
    },
    active: {
        type: Boolean,
        default: true,
    },
}, { timestamps: true });

const SocialAccounModel = mongoose.model('SocialAccount', socialAccountSchema);


module.exports = SocialAccounModel;