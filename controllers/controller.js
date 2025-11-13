let { adminMessages, adminMessagesModel, postMessage, uploadFiles } = require('../models/userModel')
const { all } = require('../routes/routes');
let { v4: uuidv4 } = require('uuid');
const Joi = require('joi')
// const express = require('express')
// const multer = require('multer');
const fileValidate = require('../utils/fileValidate');
const { copyFile, deleteFile } = require('../utils/copyFile');
const { db } = require('../config/config');
const { json } = require('express');

let modelController = {
    getConversations: async (req, res) => {
        try {
            const parentId = req.params.adminId;
            const result = await adminMessages.getConversationsByAdmin(parentId);
            return res.status(200).json({ message: "Conversations fetched successfully", data: result });
        } catch (error) {
            return res.status(500).json({ message: error.message });
        }
    },
    getConversationsForParents: async (req, res) => {
        try {
            const parentId = req.params.adminId;
            const messagesList = await adminMessagesModel.getMessageStatusOfParent(parentId);
            if (!messagesList || messagesList.length === 0) {
                throw new Error("No conversations found for this parent/admin.");
            }
            let conversations = [];
            let profileImage, adminName;
            let lastUpdated, lastMessagetxt, message_status;
            for (let i = 0; i < messagesList.length; i++) {
                const status = messagesList[i];
                // console.log(status);
                const { thread_id, admin_id, parent_view_status, admin_block, admin_mute, admin_mute_endtime } = status;
                const messages = await adminMessagesModel.getMessagesByThread(thread_id);
                const adminInfo = await adminMessagesModel.getAdminDetails(admin_id);

                if (adminInfo) {
                    profileImage = adminInfo.profile_image;
                    adminName = adminInfo.name;
                }
                else {
                    profileImage = null;
                    adminName = null
                }
                if (messages && messages.length > 0) {
                    const lastMessage = messages[messages.length - 1];
                    lastUpdated = lastMessage.date_updated;
                    lastMessagetxt = lastMessage.message;
                    message_status = lastMessage.message_status;
                }
                else {
                    message_status = null;
                    lastMessagetxt = null;
                    lastUpdated = null;
                }
                conversations.push({
                    profileimage: profileImage,
                    name: adminName,
                    admin_block: admin_block,
                    admin_id: admin_id,
                    parent_id: parentId,
                    admin_mute: admin_mute,
                    admin_mute_endtime: admin_mute_endtime,
                    parent_view: parent_view_status,
                    lastMessage: lastMessagetxt,
                    lastUpdated: lastUpdated,
                    messagestatus: message_status,
                });
            }
            return res.status(200).json({ message: "details got successfully", data: conversations });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ message: error.message });
        }
    },
    getConversationWithAdmin: async (req, res) => {
        try {
            const { parentId, adminId } = req.params;
            const threads = await adminMessagesModel.getMessageStatusForParentAdmin(parentId, adminId);
            if (!threads.length) {
                throw { status: 404, message: "No conversation found" };
            }
            let allMessages = [];
            for (let i = 0; i < threads.length; i++) {
                const { thread_id } = threads[i];
                const messages = await adminMessagesModel.getMessagesByThread(thread_id);
                allMessages.push(...messages);
            }


            const adminInfo = await adminMessagesModel.getAdminDetails(adminId);
            if (!adminInfo) {
                return res.status(200).json({
                    admin: null,
                    profileImage: null,
                    messages: allMessages
                });
            }
            return res.status(200).json({
                admin: adminInfo.name,
                profileImage: adminInfo.profile_image,
                messages: allMessages
            });
        } catch (error) {
            console.error("Error in getConversationWithAdmin:", error);
            if (error.status) {
                return res.status(error.status).json(
                    error.data ? error.data : { message: error.message }
                );
            }
            return res.status(500).json({ message: error.message });
        }
    },
    sendMessage: async (req, res) => {
        const sendMessageSchema = Joi.object({
            sender_id: Joi.number().integer().required(),
            receiver_id: Joi.number().integer().required(),
            parent_id: Joi.number().integer().required(),
            message: Joi.string().min(1).max(500).required()
        })
        const { error } = sendMessageSchema.validate(req.body, {
            errors: { wrap: { label: false } },
            aboutEarly: false
        });
        if (error) {
            const errorDetails = error.details.map(err => ({ error: err.message }))
            throw { status: 400, message: errorDetails };
        }
        try {
            const { sender_id, receiver_id, parent_id, message } = req.body;
            let threadId = await postMessage.getThreadIdBetweenAdmins(sender_id, receiver_id);
            if (threadId.length == 0) {
                threadId = uuidv4();
                await postMessage.createMessageStatus({
                    thread_id: threadId,
                    parent_id,
                    admin_id: receiver_id,
                    parent_view_status: 1,
                    admin_view_status: 0
                })
            }
            await postMessage.insertMessage({
                thread_id: threadId,
                sender_id,
                receiver_id,
                message
            })
            res.status(201).json({
                threadId
            })
        } catch (error) {
            console.error(error);
            if (error.status) {
                return res.status(error.status).json({ error: error.message })
            }
            res.status(500).json({ message: 'internal Server error' })
        }
    },
    pagination: async (req, res) => {
        try {
            const { parentId, adminId } = req.params;

            const offset = req.query.offset || 0;
            const limit = req.query.limit || 2;

            const threads = await adminMessagesModel.getMessageStatusForParentAdmin(parentId, adminId);

            const threadIds = [];
            for (const thread of threads) {
                threadIds.push(thread.thread_id);
            }

            const totalMessages = await adminMessagesModel.getTotalMessagesCount(threadIds);
            const messages = await adminMessagesModel.getPaginatedMessages(threadIds, offset, limit);
            console.log(messages);
            console.log(totalMessages);

            // const adminInfo = await adminMessagesModel.getAdminDetails(adminId);
            // if (!adminInfo) {
            //     return res.status(200).json({
            //         admin: null,
            //         profileImage: null,
            //         offset,
            //         limit,
            //         messages: allMessages,
            //     });
            // }
            return res.status(200).json({
                totalmsgs: totalMessages[0].total,
                totalPages: Math.ceil(totalMessages[0].total / limit),
                messages
            });
        } catch (error) {
            console.error(error);
            if (error.status) {
                return res.status(error.status).json(
                    error.data ? error.data : { message: error.message }
                );
            }
            return res.status(500).json({ message: error.message });
        }
    },
    upload: async (req, res) => {
        const formData = Joi.object({
            sender_id: Joi.number().integer().required(),
            receiver_id: Joi.number().integer().required(),
            message_id: Joi.number().integer().optional()
        });

        // Validate Body
        let VALID_ERROR = formData.validate(req.body, {
            errors: { wrap: { label: false } },
            abortEarly: false
        });

        let allErrors = [];

        // Collect Joi validation errors
        if (VALID_ERROR.error) {
            allErrors = VALID_ERROR.error.details.map(err => ({
                field: err.context.key,
                message: err.message
            }));
        }

        // Validate File
        let filevalidation;
        if (req.file) {
            filevalidation = fileValidate(
                req.file,
                [".jpg", ".jpeg", ".png", "webp"],
                2
            );

            if (!filevalidation.valid) {
                allErrors.push({
                    field: "image",
                    message: filevalidation.message,
                });
            }
        }

        // If there are any validation errors
        if (allErrors.length > 0) {
            // const base64Result = await cypherResponce.generate(req.session.encKey, allErrors);
            return res.status(422).json({
                message: allErrors
            });
        } else {
            try {
                const { sender_id, receiver_id } = req.body;

                let threadId = await postMessage.getThreadIdBetweenAdmins(sender_id, receiver_id);
                if (!threadId) {
                    threadId = uuidv4();
                    await postMessage.createMessageStatus({
                        thread_id: threadId,
                        parent_id: sender_id,
                        admin_id: receiver_id,
                        parent_view_status: 1,
                        admin_view_status: 0
                    })
                }
                let messageId = await postMessage.insertMessage({
                    thread_id: threadId,
                    sender_id,
                    receiver_id
                })
                // // console.log("Thread ID:", threadId);
                // let finalMessageId = message_id;
                // if (!finalMessageId) {
                //     const newMsg = await postMessage.insertMessage({
                //         thread_id: threadId,
                //         sender_id,
                //         receiver_id
                //     })

                //      console.log(newMsg);
                //     finalMessageId = newMsg[0];
                // }

                // const latestFile = await postMessage.getLatestMessageById(finalMessageId);
                // if (latestFile) {
                //     await deleteFile(`uploads/messages/${threadId}/${latestFile.file_url}`);
                //     await postMessage.deleteFileRecordById(latestFile.id)
                // }

                if (req.file) {
                    const destFolder = `messages/${threadId}`;
                    await copyFile(req.file, destFolder);
                    await deleteFile(req.file.path);

                    await postMessage.fileUpload({
                        sender_id,
                        message_id: messageId[0],
                        thread_id: threadId,
                        file_name: req.file.originalname,
                        file_url: req.file.filename,
                        type: req.file.mimetype,
                        created_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
                        updated_date: new Date().toISOString().slice(0, 19).replace('T', ' ')
                    })
                }
                return res.status(201).json({
                    message: "uploaded successfully",
                    file_url: req.file.filename
                })
            } catch (error) {
                return res.status(500).json({
                    message: "Internal Server error",
                    error: error.message
                })
            }
        }
    },
    updatefile: async (req, res) => {
        // if(req.body) {

        // } else {
        //     return res.status(400).json({ message: "Invalid Data." });
        // }
        try {
            let formvalidation = Joi.object({
                sender_id: Joi.number().integer().required(),
                receiver_id: Joi.number().integer().required()
            })

            let { error } = formvalidation.validate(req.body, { errors: { wrap: { label: false } }, abortEarly: false })
            let errorDetails = []
            if (error) {
                errorDetails = error.details.map(err => ({
                    field: err.context.key,
                    message: err.message
                }))
            }
            let filevalidation;
            if (req.file) {
                filevalidation = fileValidate(
                    req.file,
                    [".jpg", ".jpeg", ".png", "webp"],
                    2
                );

                if (!filevalidation.valid) {
                    errorDetails.push({
                        field: "image",
                        message: filevalidation.message,
                    });
                }
            }
            if (!req.file) {
                errorDetails.push({
                    field: 'image',
                    message: 'Atlest one image is required'
                })
            }
            if (errorDetails.length > 0) {
                return res.status(422).json({ message: errorDetails })
            } else {
                let image_id = req.params.id
                const { sender_id, receiver_id } = req.body;
                // let trx = false;
                try {
                    // trx = await db.transaction();
                    let file = await postMessage.getFileDataById(image_id);
                    if (!file || file.length === 0) {
                        return res.status(404).json({ message: "File not found or message not linked." });
                    }

                    let message = await postMessage.getMessageById(file[0].message_id);
                    console.log(message);

                    if (Number(message.sender_id) !== Number(sender_id))
                        return res.status(403).json({ message: "Unauthorized update" });


                    // const threadId = message.thread_id;
                    //  await deleteFile(`uploads/messages/${threadId}/${file[0].file_url}`);
                    // await copyFile(req.file, `messages/${threadId}`);

                    let updateData = {
                        file_name: req.file.originalname,
                        file_url: req.file.filename,
                        type: req.file.mimetype,
                        message_id: file[0].message_id
                    }
                    // console.log('message:',message);
                    let result = await postMessage.update(image_id, updateData);

                    // await trx.commit();
                    //console.log('result:',result);
                    return res.status(200).json({ data: req.file })

                } catch (error) {
                    // if (trx) {
                    //     await trx.rollback();
                    // }
                    console.log('error:', error);

                    return res.status(409).json({
                        errorCode: 'API_ERROR',
                        message: 'Cannot update the file'
                    })
                }
            }
        } catch (error) {
            return res.status(422).json({ message: error.message })
        }
    },
    arrayUpload: async (req, res) => {
        let userFiles = [];
        const formData = Joi.object({
            sender_id: Joi.number().integer().required(),
            receiver_id: Joi.number().integer().required()
        });

        // Validate Body
        let VALID_ERROR = formData.validate(req.body, {
            errors: { wrap: { label: false } },
            abortEarly: false
        });

        let allErrors = [];

        // Collect Joi validation errors
        if (VALID_ERROR.error) {
            allErrors = VALID_ERROR.error.details.map(err => ({
                field: err.context.key,
                message: err.message
            }));
        }

        // Validate File

        if (!req.files || req.files.length === 0) {
            allErrors.push({
                field: 'images',
                message: "Atleast one image is required"
            })
        } else {
            for (let i = 0; i < req.files.length; i++) {
                const file = req.files[i];
                console.log(file);

                const filevalidation = fileValidate(file, ['.jpg', '.jpeg', '.png', '.webp'], 2);
                if (!filevalidation.valid) {
                    allErrors.push({
                        field: `images[${i}]`,
                        message: filevalidation.message
                    });
                }
            }
        }
        try {
            const { sender_id, receiver_id } = req.body;
            let threadId = await postMessage.getThreadIdBetweenAdmins(sender_id, receiver_id);
            if (!threadId) {
                threadId = uuidv4();
                await postMessage.createMessageStatus({
                    thread_id: threadId,
                    parent_id: sender_id,
                    admin_id: receiver_id,
                    parent_view_status: 1,
                    admin_view_status: 0,
                    created_date: new Date(),
                    updated_date: new Date()
                });
            }
            const newMessage = await postMessage.insertMessage({
                thread_id: threadId,
                sender_id,
                receiver_id,
                message: "",
                created_date: new Date(),
                updated_date: new Date()
            });

            if (req.files) {
                for (let cont = 0; cont < req.files.length; cont++) {
                    // Upload File
                    copyFile(req.files[cont], `admin-messages/${threadId}`)
                        .then((data) => { })
                        .catch((error) => {
                            throw {
                                errorCode: "API_ERROR",
                                message: "API error occurred during question creation",
                            };
                        });

                    // Delete File
                    await deleteFile(req.files[cont].path);

                    let fileData = {
                        message_id: newMessage[0],
                        sender_id,
                        thread_id: threadId,
                        file_name: req.files[cont].originalname,
                        file_url: req.files[cont].filename,
                        type: req.files[cont].mimetype,

                    };

                    let newFile = await postMessage.fileUpload(
                        fileData
                    );

                    userFiles.push({
                        id: newFile[0],
                        messageId: newMessage[0],
                        file_name: fileData.filename,
                        file_url: fileData.file_url,
                        type: fileData.type,
                        created_date: new Date(),
                        updated_date: new Date()
                    });
                }
            }
            // If there are any validation errors
            if (allErrors.length > 0) {
                // const base64Result = await cypherResponce.generate(req.session.encKey, allErrors);
                return res.status(422).json({
                    message: allErrors
                });
            }
            return res.status(201).json({
                message: "uploaded successfully",
                userFiles
            })
        }
        catch (error) {
            console.error("error", error);
            return res.status(500).json({
                message: "Internal Server Error",
                error: error.message
            });
        }
    },

    fieldsUpload: async (req, res) => {
        const formData = Joi.object({
            sender_id: Joi.number().integer().required(),
            receiver_id: Joi.number().integer().required()
        });

        // Validate Body
        let VALID_ERROR = formData.validate(req.body, {
            errors: { wrap: { label: false } },
            abortEarly: false
        });

        let allErrors = [];

        // Collect Joi validation errors
        if (VALID_ERROR.error) {
            allErrors = VALID_ERROR.error.details.map(err => ({
                field: err.context.key,
                message: err.message
            }));
        }

        // Validate File

        if (!req.files || Object.keys(req.files).length === 0) {
            allErrors.push({
                field: 'images',
                message: "Atleast one image is required"
            })
        } else {
            for (let key in req.files) {
                const fileArr = req.files[key];
                for (let i = 0; i < fileArr.length; i++) {
                    const file = fileArr[i];
                    const filevalidation = fileValidate(file, ['.jpg', '.jpeg', '.png', '.webp'], 2);
                    if (!filevalidation.valid) {
                        allErrors.push({
                            field: `images[${i}]`,
                            message: filevalidation.message
                        });
                    }
                }
            }
        }
        try {
            let { sender_id, receiver_id } = req.body
            let threadId = await postMessage.getThreadIdBetweenAdmins(sender_id, receiver_id)
            if (!threadId) {
                threadId = uuidv4();
                await postMessage.createMessageStatus({
                    thread_id: threadId,
                    parent_id: sender_id,
                    admin_id: receiver_id,
                    created_date: new Date(),
                    updated_date: new Date()
                });

            }
            let [messageId] = await postMessage.insertMessage({
                thread_id: threadId,
                sender_id,
                receiver_id,
                admin_id: receiver_id,
                parent_id: sender_id,
                message_status: 1,
                date_created: new Date(),
                date_updated: new Date()
            })
            console.log(messageId);


            for (let key in req.files) {
                const filesArray = req.files[key];
                console.log(filesArray);
                for (let i = 0; i < filesArray.length; i++) {
                    const file = filesArray[i];
                    try {
                        await copyFile(file, `fields/${threadId}`)
                        await deleteFile(file.path)
                        await postMessage.fileUpload({
                            sender_id,
                            thread_id: threadId,
                            message_id: messageId,
                            file_name: file.originalname,
                            file_url: file.filename,
                            type: file.mimetype,
                            created_date: new Date(),
                            updated_date: new Date()
                        })
                    } catch (error) {
                        return res.status(409).json({
                            errorCode: 'API_ERROR',
                            message: 'Cannot upload the file'
                        })
                    }
                }
            }
            if (allErrors.length > 0) {
                // const base64Result = await cypherResponce.generate(req.session.encKey, allErrors);
                return res.status(422).json({
                    message: allErrors
                });
            }

            return res.status(201).json({ data: req.files })

        }
        catch (error) {
            console.error("CATCH BLOCK TRIGGERED:", error);
            return res.status(422).json({ message: error.message })
        }
    },
    arrayFileUpload: async (req, res) => {
        const formData = Joi.object({
            sender_id: Joi.number().integer().required(),
            receiver_id: Joi.number().integer().required(),
            message: Joi.string().required()
        });

        // Validate Body
        let VALID_ERROR = formData.validate(req.body, {
            errors: { wrap: { label: false } },
            abortEarly: false
        });

        let allErrors = [];

        // Collect Joi validation errors
        if (VALID_ERROR.error) {
            allErrors = VALID_ERROR.error.details.map(err => ({
                field: err.context.key,
                message: err.message
            }));
        }

        // Validate File

        if (!req.files || req.files.length === 0) {
            allErrors.push({
                field: 'images',
                message: "Atleast one image is required"
            })
        } else {
            for (let i = 0; i < req.files.length; i++) {
                const file = req.files[i];
                console.log(file);

                const filevalidation = fileValidate(file, ['.jpg', '.jpeg', '.png', '.webp'], 2);
                if (!filevalidation.valid) {
                    allErrors.push({
                        field: `images[${i}]`,
                        message: filevalidation.message
                    });
                }
            }
        }
        try {
            const { sender_id, receiver_id, message } = req.body;
            let messageBody = JSON.parse(message)
            const text = messageBody.text;

            let threadId = await uploadFiles.getThreadId(sender_id, receiver_id);
            if (!threadId) {
                threadId = uuidv4();
            }
            let updateData = {
                thread_id: threadId,
                parent_id: sender_id,
                admin_id: receiver_id,
                sender_id,
                receiver_id,
                message: text
            };

            const [messageId] = await uploadFiles.createMessage(updateData);
            // console.log(messageId);

            if (req.files && req.files.length > 0) {
                const result = req.files.map(file => {
                    const imgData = {
                        file_name: file.originalname,
                        thread_id: threadId,
                        sender_id,
                        file_url: file.filename,
                        type: file.mimetype,
                        message_id: messageId
                    };
                    return uploadFiles.saveimg(imgData);
                });
                return res.status(200).json({
                    message: "Message and images uploaded successfully",
                    data: {
                        thread_id: threadId,
                        message_id: messageId,
                        total_images: req.files.length
                    }
                });
            }
        }
        catch (error) {
            console.error("Upload error:", error);
            return res.status(500).json({
                errorCode: "API_ERROR",
                message: "Error while uploading message and images"
            });
        }

    },
    message: async (req, res) => {
        const formData = Joi.object({
            text: Joi.string().required(),
            image_id: Joi.number().min(1).optional(),
        });

        // Validate Body
        let VALID_ERROR = formData.validate(req.body, {
            errors: { wrap: { label: false } },
            abortEarly: false
        });

        let allErrors = [];

        // Collect Joi validation errors
        if (VALID_ERROR.error) {
            allErrors = VALID_ERROR.error.details.map(err => ({
                field: err.context.key,
                message: err.message
            }));
        }

        // Validate File
        let filevalidation;
        if (req.file) {
            filevalidation = fileValidate(
                req.file,
                [".jpg", ".jpeg", ".png", "webp"],
                2
            );

            if (!filevalidation.valid) {
                allErrors.push({
                    field: "image",
                    message: filevalidation.message,
                });
            }
        }

        // If there are any validation errors
        if (allErrors.length > 0) {
            // const base64Result = await cypherResponce.generate(req.session.encKey, allErrors);
            return res.status(422).json({
                message: allErrors
            });
        }

        try {
            const { id } = req.params;
            const { text, image_id } = req.body;

            const message = await uploadFiles.getMsgById(id);
            if (!message) {
                throw { errorCode: "VALID_ERROR", message: "Invalid Message." };
            }
            if (message && text) {
                await uploadFiles.updateMessageByText(id, text);
            }

            if (req.file && image_id) {
                const image = await uploadFiles.getImageById(image_id);
                if (!image) {
                    throw { errorCode: "VALID_ERROR", message: "Invalid Image." };
                }
                const newImageData = {
                    file_name: req.file.originalname,
                    file_url: req.file.filename,
                    type: req.file.mimetype,
                    message_id: id
                };
                // console.log(req.file)
                // console.log("Rows updated:", updated);
                await uploadFiles.updateImage(id, image_id, newImageData);
                let threadId = image.thread_id;
                const destFolder = `messages/${threadId}`;
                await copyFile(req.file, destFolder);
                console.log("Trying to delete:", `uploads/${destFolder}/${image.file_url}`);
                await deleteFile(`uploads/${destFolder}/${image.file_url}`);
            }
            return res.status(200).json({ message: "Message updated successfully" });
        }
        catch (error) {
            if (error.errorCode === "VALID_ERROR") {
                return res.status(422).json({
                    message: error.message,
                });
            }
            return res.status(409).json({
                message: error.message,
            })
        }
    },
}

module.exports = modelController;