################################################################################
# Copyright (c) 2018-2024, NVIDIA CORPORATION. All rights reserved.
#
# Permission is hereby granted, free of charge, to any person obtaining a
# copy of this software and associated documentation files (the "Software"),
# to deal in the Software without restriction, including without limitation
# the rights to use, copy, modify, merge, publish, distribute, sublicense,
# and/or sell copies of the Software, and to permit persons to whom the
# Software is furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in
# all copies or substantial portions of the Software.
#
# THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
# IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
# FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
# THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
# LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
# FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OT# DEALINGS IN THE SOFTWARE.
#
# Edited by Marcos Luciano
# https://www.github.com/marcoslucianops
################################################################################

CUDA_VER ?= 12.6

TARGET_LIB = libnvdsinfer_custom_impl_Yolo.so
SRCS = nvdsparsebbox_YoloV8.cpp

CXX := g++
CXXFLAGS := -Wall -std=c++17 -shared -fPIC

INCLUDES := \
-I/opt/nvidia/deepstream/deepstream-7.1/sources/includes \
-I/usr/local/cuda-$(CUDA_VER)/include

LIBS := -L/usr/local/cuda-$(CUDA_VER)/lib64 -lcudart

all:
	$(CXX) $(CXXFLAGS) $(INCLUDES) $(SRCS) -o $(TARGET_LIB) $(LIBS)

clean:
	rm -f $(TARGET_LIB)


