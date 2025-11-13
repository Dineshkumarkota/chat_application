const express = require('express');
const router = express.Router();
const modelController = require('../controllers/controller');
// const multer = require('multer');
// const upload = multer({ dest: 'uploads/' });
const fileUpload=require('../middleware/fileUpload')

router.get('/admin/:adminId/conversations', modelController.getConversations);

router.get('/admin/:adminId/conversationsList', modelController.getConversationsForParents);

router.get('/parent/:parentId/admin/:adminId/conversations', modelController.getConversationWithAdmin);

router.get('/pages/parent/:parentId/admin/:adminId', modelController.pagination)

router.post('/sendmessage', modelController.sendMessage)

// router.post('/profile', upload.single('profilePic'),modelController.upload)

// router.post('/photos/upload', upload.array('profilePics',3), modelController.arrayUpload);

// const uploadMiddleware = upload.fields([{ name: 'avatar', maxCount: 1 }, { name: 'gallery', maxCount: 8 }])
// router.post('/cool-profile', uploadMiddleware,modelController.fieldsUpload)
router.post('/profile',fileUpload.single('profilepic'),modelController.upload);
 
router.post('/photos/upload', fileUpload.array('profilepics',3), modelController.arrayUpload);

router.put('/profile/update/:id',fileUpload.single('profilepic'),modelController.updatefile)
const uploadMiddleware = fileUpload.fields([{ name: 'avatar', maxCount: 1 }, { name: 'gallery', maxCount: 8 }])
router.post('/cool-profile', uploadMiddleware,modelController.fieldsUpload)



// ______________________________________

router.post("/upload-messages", fileUpload.array("images", 2),modelController.arrayFileUpload);
router.put("/message/:id", fileUpload.single("image"), modelController.message);



router.use(/.*/, (req, res) => {
    return res.status(404).json({ message: 'Enter a valid Url' })
})
module.exports = router;

