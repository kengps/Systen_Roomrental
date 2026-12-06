const {auth} = require('../middleware/auth');
const {adminCheck} = require('../middleware/adminCheck');
const {scope, ownsDoc} = require('../middleware/scope');
const {roomHistory, addManualRoomHistory} = require('../../../adapters/controllers/roomHistoryController');
const express = require('express');
const { createRoom, addRentDetails, listRentDetails, listRoom, collectRent, addTenetRoom, updatePrice, updateUnitMeter, apartmant, apartmantData } = require('../../../adapters/controllers/roomController');
const { Hono } = require('hono');


const appRooms = new Hono()


appRooms.post('/create-rooms', auth, adminCheck, scope, createRoom);

appRooms.put('/update-price', auth, adminCheck, scope, updatePrice);
appRooms.put('/update-unit-meter', auth, adminCheck, scope, updateUnitMeter);


appRooms.post('/collect', auth, adminCheck, scope, collectRent);


appRooms.post('/collectrent', auth, adminCheck, scope, addRentDetails);

appRooms.get('/listroom', auth, adminCheck, scope, listRoom)

// ประวัติห้องรายเดือน (เจ้าของ/พนักงาน)
appRooms.get('/rooms/:roomId/history', auth, adminCheck, scope, ownsDoc('Room', 'roomId', {ownerField: 'owner'}), roomHistory)
appRooms.post('/rooms/:roomId/history', auth, adminCheck, scope, ownsDoc('Room', 'roomId', {ownerField: 'owner'}), addManualRoomHistory)

appRooms.get('/listrent', auth, adminCheck, scope, listRentDetails)


appRooms.put('/update', auth, adminCheck, scope, addTenetRoom)


//apartmentName
// appRooms.post('/apartment-address', apartmant);
// appRooms.get('/apartment', apartmantData);


module.exports = appRooms